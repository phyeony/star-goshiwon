import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminUserOrNull } from "@/lib/supabase-server";
import { getSupabaseServiceClient } from "@/lib/supabase";
import { simulatorEnabled } from "@/lib/whatsapp/simulator";
import { DEAD_BOOKING_STATUSES } from "@/lib/whatsapp/store";

const bodySchema = z.object({ conversationId: z.string().uuid(), closeRequests: z.boolean().default(false) });

// Staging and `next dev` only: deletes a chat (its messages and agent runs
// go with it, ON DELETE CASCADE), so the next message from that number starts
// a fresh chat and the agent treats the sender as a new guest. For testing
// with the same phone number many times. Booking requests are kept (a new
// chat links itself to the number's latest request again) unless
// closeRequests is set: then the number's open requests are marked "closed"
// (not deleted), so the agent sees a guest who hasn't sent a request yet.
export async function POST(req: NextRequest) {
  if (!simulatorEnabled()) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!(await getAdminUserOrNull())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_body" }, { status: 400 });

  const db = getSupabaseServiceClient();
  if (parsed.data.closeRequests) {
    const { data: chat, error: readError } = await db
      .from("whatsapp_conversations")
      .select("wa_phone")
      .eq("id", parsed.data.conversationId)
      .maybeSingle();
    if (readError) {
      console.error("WhatsApp chat reset failed:", readError.message);
      return NextResponse.json({ error: "reset_failed" }, { status: 500 });
    }
    if (chat?.wa_phone) {
      const { error: closeError } = await db
        .from("booking_requests")
        .update({ status: "closed" })
        .eq("whatsapp_number", `+${chat.wa_phone}`)
        .not("status", "in", `(${DEAD_BOOKING_STATUSES.join(",")})`);
      if (closeError) {
        console.error("WhatsApp chat reset failed:", closeError.message);
        return NextResponse.json({ error: "reset_failed" }, { status: 500 });
      }
    }
  }

  const { error } = await db
    .from("whatsapp_conversations")
    .delete()
    .eq("id", parsed.data.conversationId);
  if (error) {
    console.error("WhatsApp chat reset failed:", error.message);
    return NextResponse.json({ error: "reset_failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
