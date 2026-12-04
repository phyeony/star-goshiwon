import { NextResponse } from "next/server";
import { getAdminUserOrNull } from "@/lib/supabase-server";
import { getSupabaseServiceClient } from "@/lib/supabase";
import { scheduleRuns } from "@/lib/whatsapp/runtime";
import { SAMPLE_PHONE_PREFIX, nextSampleRound, sampleChats, sampleRows } from "@/lib/whatsapp/sample-chats";
import { simulatorEnabled } from "@/lib/whatsapp/simulator";

// Staging and `next dev` only: creates a new round of test chats, one per
// sample case (lib/whatsapp/sample-chats.ts), and queues the agent for each.
// Earlier rounds and their ratings are kept. Cases with booking requests get
// test requests (guest name SAMPLE_GUEST_NAME) for the chat's number, so the
// agent finds them like a real guest's. Nothing goes to WhatsApp: sample
// numbers start with "sim-".
//
// Everything is written in a handful of bulk requests: a Worker request may
// only make a limited number of subrequests, and writing chat by chat
// stopped after 11 chats on staging.
export async function POST() {
  if (!simulatorEnabled()) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!(await getAdminUserOrNull())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const db = getSupabaseServiceClient();
  const fail = (step: string, message: string) => {
    console.error(`WhatsApp sample chats: ${step} failed:`, message);
    return NextResponse.json({ error: "samples_failed", step }, { status: 500 });
  };

  const [existing, rooms] = await Promise.all([
    db.from("whatsapp_conversations").select("wa_phone").like("wa_phone", `${SAMPLE_PHONE_PREFIX}%`),
    db.from("rooms").select("id, slug, name"),
  ]);
  if (existing.error) return fail("reading rounds", existing.error.message);
  if (rooms.error) return fail("reading rooms", rooms.error.message);

  const round = nextSampleRound((existing.data ?? []).map((r) => r.wa_phone as string));
  const chats = sampleChats(round);
  const rows = sampleRows(chats, (rooms.data ?? []) as { id: string; slug: string; name: string }[], Date.now());

  if (rows.bookings.length) {
    const { error } = await db.from("booking_requests").insert(rows.bookings);
    if (error) return fail("booking requests", error.message);
  }
  const { data: created, error: chatError } = await db
    .from("whatsapp_conversations")
    .insert(rows.conversations)
    .select("id, wa_phone");
  if (chatError) return fail("chats", chatError.message);
  const idByPhone = new Map((created ?? []).map((c) => [c.wa_phone as string, c.id as string]));

  const messages = rows.messages.map(({ conversation, ...m }) => ({ ...m, conversation_id: idByPhone.get(conversation) }));
  const { error: messageError } = await db.from("whatsapp_messages").insert(messages);
  if (messageError) return fail("messages", messageError.message);

  await scheduleRuns([...idByPhone.values()]);
  return NextResponse.json({ created: idByPhone.size, round });
}
