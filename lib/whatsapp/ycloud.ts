// YCloud (https://docs.ycloud.com), the Meta partner that connects the real
// number with coexistence: the manager keeps the WhatsApp Business app, the
// agent sends and receives through YCloud's API. Staging can stay on Meta's
// test number (WHATSAPP_PROVIDER unset = Meta, lib/whatsapp/graph.ts).
//
//   send      POST https://api.ycloud.com/v2/whatsapp/messages/sendDirectly  (X-API-Key)
//   read      POST https://api.ycloud.com/v2/whatsapp/inboundMessages/{wamid}/markAsRead
//   webhook   YCloud's own events, signed with "YCloud-Signature: t=<unix>,s=<hex>"
//             where s = HMAC-SHA256(secret, `${t}.${rawBody}`)

import { isTransient, withRetry } from "@/lib/retry";
import type { WhatsAppEvent } from "./payload";
import { timingSafeEqual } from "./signature";

export interface YCloudConfig {
  provider: "ycloud";
  apiKey: string;
  /** The business number, E.164 ("+8210…"). */
  from: string;
  fetchImpl?: typeof fetch;
  retryDelaysMs?: number[];
  sleep?: (ms: number) => Promise<void>;
}

export const YCLOUD_API = "https://api.ycloud.com/v2";

export class YCloudError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "YCloudError";
  }
}

/** "+82 10-1234 5678" → "+821012345678". */
export function e164(phone: string): string {
  return `+${phone.replace(/\D/g, "")}`;
}

// Same retry rule as Meta: only rate limits, server errors and dropped
// connections, never a 4xx or a timeout (the message may already be out).
function call(cfg: YCloudConfig, path: string, body?: unknown): Promise<Record<string, unknown>> {
  return withRetry(() => callOnce(cfg, path, body), {
    delaysMs: cfg.retryDelaysMs ?? [2_000, 6_000],
    shouldRetry: (e) => (e instanceof YCloudError ? e.status !== undefined && isTransient(e, e.status) : isTransient(e)),
    sleep: cfg.sleep,
  });
}

async function callOnce(cfg: YCloudConfig, path: string, body?: unknown): Promise<Record<string, unknown>> {
  const doFetch = cfg.fetchImpl ?? fetch;
  const res = await doFetch(`${YCLOUD_API}${path}`, {
    method: "POST",
    headers: { "x-api-key": cfg.apiKey, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new YCloudError(`YCloud HTTP ${res.status}: ${text.slice(0, 300)}`, res.status);
  }
  const text = await res.text().catch(() => "");
  try {
    return text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

// sendDirectly answers with the message's status; "failed" means Meta refused
// it (closed 24-hour window, bad number, …).
async function send(cfg: YCloudConfig, message: Record<string, unknown>): Promise<string> {
  const json = await call(cfg, "/whatsapp/messages/sendDirectly", { from: e164(cfg.from), ...message });
  if (json.status === "failed") {
    throw new YCloudError(`YCloud: message failed: ${String(json.errorCode ?? "")} ${String(json.errorMessage ?? "")}`.trim());
  }
  const id = (typeof json.wamid === "string" && json.wamid) || (typeof json.id === "string" && json.id) || "";
  if (!id) throw new YCloudError("YCloud: no message id in the response");
  return id;
}

export function ycloudSendText(cfg: YCloudConfig, to: string, text: string): Promise<string> {
  return send(cfg, { to: e164(to), type: "text", text: { body: text, preview_url: false } });
}

export function ycloudSendTemplate(
  cfg: YCloudConfig,
  to: string,
  template: { name: string; language: string; bodyParams: string[] },
): Promise<string> {
  return send(cfg, {
    to: e164(to),
    type: "template",
    template: {
      name: template.name,
      language: { code: template.language },
      components: [{ type: "body", parameters: template.bodyParams.map((text) => ({ type: "text", text })) }],
    },
  });
}

/** Blue ticks on a guest message (and the ones before it). Takes the wamid. */
export async function ycloudMarkRead(cfg: YCloudConfig, waMessageId: string): Promise<void> {
  await call(cfg, `/whatsapp/inboundMessages/${encodeURIComponent(waMessageId)}/markAsRead`);
}

// ─── Webhook ───

/** Events to subscribe the webhook endpoint to in YCloud's console. */
export const YCLOUD_EVENTS = ["whatsapp.inbound_message.received", "whatsapp.smb.message.echoes"];

const SIGNATURE_TOLERANCE_S = 300;

async function hmacHex(secret: string, data: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function signYCloudBody(rawBody: string, secret: string, t: number): Promise<string> {
  return `t=${t},s=${await hmacHex(secret, `${t}.${rawBody}`)}`;
}

export async function verifyYCloudSignature(
  rawBody: string,
  header: string | null,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    }),
  );
  const t = Number(parts.t);
  const s = (parts.s ?? "").toLowerCase();
  if (!Number.isFinite(t) || !s || Math.abs(nowSeconds - t) > SIGNATURE_TOLERANCE_S) return false;
  return timingSafeEqual(s, await hmacHex(secret, `${t}.${rawBody}`));
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === "object" ? (v as Json) : {});
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const digits = (v: unknown): string => str(v).replace(/\D/g, "");

const IGNORED_TYPES = new Set(["reaction", "system", "unsupported", "ephemeral", "request_welcome"]);

function body(m: Json): string {
  const type = str(m.type);
  switch (type) {
    case "text":
      return str(obj(m.text).body);
    case "button":
      return str(obj(m.button).text);
    case "interactive": {
      const i = obj(m.interactive);
      return str(obj(i.button_reply).title) || str(obj(i.list_reply).title);
    }
    case "location": {
      const l = obj(m.location);
      return [str(l.name), str(l.address)].filter(Boolean).join(", ");
    }
    default:
      return str(obj(m[type]).caption);
  }
}

function toDate(v: unknown): Date {
  const ms = Date.parse(str(v));
  return Number.isFinite(ms) ? new Date(ms) : new Date();
}

/**
 * YCloud's webhook event → the same events Meta's webhook gives
 * (lib/whatsapp/payload.ts). phoneNumberId holds our number's digits, so the
 * route can ignore other numbers on the account.
 */
export function parseYCloudWebhook(event: unknown): WhatsAppEvent[] {
  const e = obj(event);
  const type = str(e.type);
  if (type === "whatsapp.inbound_message.received") {
    const m = obj(e.whatsappInboundMessage);
    const mType = str(m.type);
    const from = digits(m.from);
    const id = str(m.wamid) || str(m.id);
    if (!from || !id || IGNORED_TYPES.has(mType)) return [];
    return [
      {
        kind: "guest_message",
        phoneNumberId: digits(m.to),
        waPhone: from,
        profileName: str(obj(m.customerProfile).name),
        waMessageId: id,
        sentAt: toDate(m.sendTime || e.createTime),
        messageType: mType || "unknown",
        body: body(m),
      },
    ];
  }
  if (type === "whatsapp.smb.message.echoes") {
    const m = obj(e.whatsappMessage);
    const mType = str(m.type);
    const to = digits(m.to);
    const id = str(m.wamid) || str(m.id);
    if (!to || !id || IGNORED_TYPES.has(mType)) return [];
    return [
      {
        kind: "manager_echo",
        phoneNumberId: digits(m.from),
        waPhone: to,
        waMessageId: id,
        sentAt: toDate(m.sendTime || m.createTime || e.createTime),
        messageType: mType || "unknown",
        body: body(m),
      },
    ];
  }
  return [];
}
