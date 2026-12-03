import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminUserOrNull } from "@/lib/supabase-server";
import { getSupabaseServiceClient } from "@/lib/supabase";
import { simulatorEnabled } from "@/lib/whatsapp/simulator";

const bodySchema = z.object({ conversationId: z.string().uuid() });

// Staging and `next dev` only: deletes a chat (its messages and agent runs
// go with it, ON DELETE CASCADE), so the next message from that number starts
// a fresh chat and the agent treats the sender as a new guest. For testing
// with the same phone number many times. Booking requests are kept; a new
// chat links itself to the number's latest request again.
export async function POST(req: NextRequest) {
  if (!simulatorEnabled()) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!(await getAdminUserOrNull())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_body" }, { status: 400 });

  const { error } = await getSupabaseServiceClient()
    .from("whatsapp_conversations")
    .delete()
    .eq("id", parsed.data.conversationId);
  if (error) {
    console.error("WhatsApp chat reset failed:", error.message);
    return NextResponse.json({ error: "reset_failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
