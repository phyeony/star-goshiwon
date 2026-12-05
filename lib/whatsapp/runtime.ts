// Wiring for the live agent: env keys, the queue binding and the real
// dependencies of processConversation. Every key is also listed in
// .env.example; staging uses Meta's test number.
//
//   WHATSAPP_PROVIDER         "ycloud" for the real number (coexistence through
//                             YCloud, lib/whatsapp/ycloud.ts); unset = Meta direct
//   YCLOUD_API_KEY            YCloud API key (Developers > API Keys)
//   YCLOUD_WEBHOOK_SECRET     signing secret of the YCloud webhook endpoint
//   WHATSAPP_BUSINESS_NUMBER  also the number YCloud sends from
//
//   WHATSAPP_APP_SECRET       Meta app secret (webhook signatures)
//   WHATSAPP_VERIFY_TOKEN     any random string, also typed into Meta's webhook form
//   WHATSAPP_ACCESS_TOKEN     System User permanent token
//   WHATSAPP_PHONE_NUMBER_ID  the number the agent answers on
//   WHATSAPP_INTERNAL_TOKEN   32+ random characters (openssl rand -hex 32); lets the queue call /api/whatsapp/process
//   WHATSAPP_GRAPH_VERSION    optional, e.g. v24.0
//   WHATSAPP_BOOKING_TEMPLATE base name of the approved booking-received templates
//                             (e.g. booking_request_received, plus _ask_men_only);
//                             empty = don't send it (lib/whatsapp/booking-received.ts)
//   WHATSAPP_BOOKING_TEMPLATE_LANG  optional, default "en"
//   OPENAI_API_KEY etc.       the model provider chosen in whatsapp_settings

import { createPassportLink, logPassport } from "@/lib/passport/service";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { createLlmClient, retryingClient, type ProviderName } from "@/lib/whatsapp-agent/llm";
import { markRead, sendTemplate, sendText, type GraphConfig } from "./graph";
import { BOOKING_FOLLOWUP_DELAY_SECONDS, type BookingReceivedDeps } from "./booking-received";
import { processConversation, type ProcessDeps, type ProcessResult } from "./process";
import { timingSafeEqual } from "./signature";
import { chatSoFar, loadAgentContext, recordBookingReceived, supabaseStore } from "./store";

// The webhook queues a job this long after each guest message (burst wait).
export const QUEUE_DELAY_SECONDS = 15;

// An agent run for a chat, or the booking-received check for a request.
export type QueueJob = { conversationId: string } | { bookingFollowup: string };

interface QueueBinding {
  send(body: QueueJob, options?: { delaySeconds?: number }): Promise<void>;
  sendBatch(messages: { body: QueueJob; delaySeconds?: number }[]): Promise<void>;
}

function env(name: string): string {
  return process.env[name] ?? "";
}

export function siteUrl(): string {
  return env("NEXT_PUBLIC_SITE_URL") || "https://goshiwonseoul.com";
}

export function usesYCloud(): boolean {
  return env("WHATSAPP_PROVIDER").toLowerCase() === "ycloud";
}

/** True when the keys for sending are set (either provider). */
export function canSendWhatsApp(): boolean {
  return usesYCloud()
    ? Boolean(env("YCLOUD_API_KEY") && env("WHATSAPP_BUSINESS_NUMBER"))
    : Boolean(env("WHATSAPP_ACCESS_TOKEN") && env("WHATSAPP_PHONE_NUMBER_ID"));
}

export function graphConfig(): GraphConfig {
  if (usesYCloud()) {
    const apiKey = env("YCLOUD_API_KEY");
    const from = env("WHATSAPP_BUSINESS_NUMBER");
    if (!apiKey || !from) throw new Error("YCLOUD_API_KEY / WHATSAPP_BUSINESS_NUMBER not set");
    return { provider: "ycloud", apiKey, from };
  }
  const accessToken = env("WHATSAPP_ACCESS_TOKEN");
  const phoneNumberId = env("WHATSAPP_PHONE_NUMBER_ID");
  if (!accessToken || !phoneNumberId) {
    throw new Error("WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID not set");
  }
  return { accessToken, phoneNumberId, apiVersion: env("WHATSAPP_GRAPH_VERSION") || undefined };
}

/** True when the internal call carries WHATSAPP_INTERNAL_TOKEN. */
// A shorter token is treated as unset, so a placeholder like "test" can't
// open the route by mistake. `openssl rand -hex 32` gives 64 characters.
export const MIN_INTERNAL_TOKEN_LENGTH = 32;

export function isInternalCall(authorization: string | null, token = env("WHATSAPP_INTERNAL_TOKEN")): boolean {
  if (token.length < MIN_INTERNAL_TOKEN_LENGTH || !authorization) return false;
  return timingSafeEqual(authorization, `Bearer ${token}`);
}

/**
 * Queues an agent run for a conversation. In `next dev`, or without a queue
 * binding, it returns false and the caller runs it in the background.
 */
export async function enqueue(job: QueueJob, delaySeconds = QUEUE_DELAY_SECONDS): Promise<boolean> {
  // `next dev` emulates the queue binding but has no consumer, so a job
  // sent there would never run.
  if (process.env.NODE_ENV === "development") return false;
  try {
    const { env: cf } = await getCloudflareContext({ async: true });
    const queue = (cf as unknown as { WHATSAPP_QUEUE?: QueueBinding }).WHATSAPP_QUEUE;
    if (!queue) return false;
    await queue.send(job, { delaySeconds });
    return true;
  } catch {
    return false;
  }
}

/**
 * Queues agent runs for many chats in one request per 100 (a Worker request
 * may only make a limited number of subrequests). Without a queue (local
 * dev) each chat runs in the background as scheduleRun does.
 */
export async function scheduleRuns(conversationIds: string[]): Promise<void> {
  let queue: QueueBinding | undefined;
  if (process.env.NODE_ENV !== "development") {
    try {
      const { env: cf } = await getCloudflareContext({ async: true });
      queue = (cf as unknown as { WHATSAPP_QUEUE?: QueueBinding }).WHATSAPP_QUEUE;
    } catch {
      queue = undefined;
    }
  }
  if (!queue) {
    for (const id of conversationIds) await scheduleRun(id);
    return;
  }
  for (let i = 0; i < conversationIds.length; i += 100) {
    await queue.sendBatch(
      conversationIds.slice(i, i + 100).map((conversationId) => ({ body: { conversationId }, delaySeconds: QUEUE_DELAY_SECONDS })),
    );
  }
}

/**
 * Runs the agent for a chat after the burst wait: through the queue, or
 * (local dev, no queue) in the background of this request.
 */
export async function scheduleRun(conversationId: string): Promise<void> {
  if (await enqueue({ conversationId })) return;
  const job = new Promise((r) => setTimeout(r, QUEUE_DELAY_SECONDS * 1000)).then(() =>
    runConversation(conversationId),
  );
  try {
    const { ctx } = await getCloudflareContext({ async: true });
    ctx.waitUntil(job.catch((e) => console.error("whatsapp: local run failed", e)));
  } catch {
    job.catch((e) => console.error("whatsapp: local run failed", e));
  }
}

export function liveDeps(): ProcessDeps {
  return {
    store: supabaseStore,
    sender: {
      sendText: (to, text) => sendText(graphConfig(), to, text),
      markRead: (id) => markRead(graphConfig(), id),
    },
    makeLlm: (s) =>
      retryingClient(
        createLlmClient(s.llmProvider as ProviderName, s.llmModel, process.env, {
          reasoningEffort: s.llmEffort ?? undefined,
          timeoutMs: 45_000,
        }),
      ),
    loadContext: () => loadAgentContext(siteUrl()),
    makeVerifyLink: async (requestId) => {
      const url = await createPassportLink(requestId, "whatsapp_agent");
      await logPassport(requestId, null, "link_sent", "whatsapp_agent");
      return url;
    },
  };
}

export function runConversation(conversationId: string): Promise<ProcessResult> {
  return processConversation(liveDeps(), conversationId);
}

/**
 * Queues the booking-received check for BOOKING_FOLLOWUP_DELAY_SECONDS after
 * the request. Without a queue (local dev) it is skipped: a 5-minute timer
 * can't outlive the request.
 */
export async function scheduleBookingFollowup(bookingId: string): Promise<boolean> {
  return enqueue({ bookingFollowup: bookingId }, BOOKING_FOLLOWUP_DELAY_SECONDS);
}

/** Deps for the booking-received template, or null when it isn't set up. */
export function bookingReceivedDeps(): BookingReceivedDeps | null {
  const templateName = env("WHATSAPP_BOOKING_TEMPLATE");
  if (!templateName || !canSendWhatsApp()) return null;
  const cfg = graphConfig();
  return {
    templateName,
    language: env("WHATSAPP_BOOKING_TEMPLATE_LANG") || "en",
    chatSoFar,
    send: (to, template) => sendTemplate(cfg, to, template),
    record: recordBookingReceived,
  };
}
