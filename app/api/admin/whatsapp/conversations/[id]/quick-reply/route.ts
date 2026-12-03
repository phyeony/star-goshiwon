import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createPassportLink, logPassport } from "@/lib/passport/service";
import { getAdminUserOrNull } from "@/lib/supabase-server";
import { quickReplyTarget, recordQuickReply } from "@/lib/whatsapp/admin-queries";
import { sendText } from "@/lib/whatsapp/graph";
import { canSendText, renderQuickReply, sendsVerificationLink } from "@/lib/whatsapp/quick-replies";
import { getQuickReply } from "@/lib/whatsapp/quick-reply-store";
import { graphConfig } from "@/lib/whatsapp/runtime";
import { isSimulatedPhone, simMessageId } from "@/lib/whatsapp/simulator";

const bodySchema = z.object({ id: z.string().max(64) });

// Sends one of the manager's quick replies (lib/whatsapp/quick-replies.ts). It
// doesn't pause the AI: the manager only sent a stock line. The
// verification reply makes a new upload link for the linked booking request
// (the old link stops working), like 인증 링크 만들기 on the request page.
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const admin = await getAdminUserOrNull();
  if (!admin) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  const reply = parsed.success ? await getQuickReply(parsed.data.id) : null;
  if (!reply) return NextResponse.json({ error: "invalid_body" }, { status: 400 });

  const { id } = await ctx.params;
  const target = await quickReplyTarget(id);
  if (!target) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const now = new Date();
  if (!canSendText(target.lastGuestMessageAt, now)) {
    return NextResponse.json({ error: "window_closed" }, { status: 409 });
  }

  const withLink = sendsVerificationLink(reply.body);
  let link: string | undefined;
  if (withLink) {
    if (!target.bookingRequestId) return NextResponse.json({ error: "no_booking" }, { status: 409 });
    link = await createPassportLink(target.bookingRequestId, admin.email ?? "admin");
  }
  const text = renderQuickReply(reply.body, { link });

  let waMessageId: string;
  try {
    waMessageId = isSimulatedPhone(target.waPhone)
      ? simMessageId() // test chat: never sent
      : await sendText(graphConfig(), target.waPhone, text);
  } catch (e) {
    return NextResponse.json({ error: "send_failed", detail: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
  await recordQuickReply({
    conversationId: id,
    waMessageId,
    body: text,
    sentAt: now,
    asksMenOnly: reply.asks_men_only,
  });
  if (withLink && target.bookingRequestId) {
    await logPassport(target.bookingRequestId, null, "link_sent", admin.email ?? "admin");
  }
  return NextResponse.json({ ok: true });
}
