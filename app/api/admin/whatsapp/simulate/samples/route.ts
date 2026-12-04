import { NextResponse } from "next/server";
import { getAdminUserOrNull } from "@/lib/supabase-server";
import { getSupabaseServiceClient } from "@/lib/supabase";
import { scheduleRun } from "@/lib/whatsapp/runtime";
import {
  SAMPLE_GUEST_NAME,
  SAMPLE_PHONE_PREFIX,
  nextSampleRound,
  sampleChats,
  sampleMessageType,
} from "@/lib/whatsapp/sample-chats";
import { simMessageId, simulatorEnabled } from "@/lib/whatsapp/simulator";
import { insertMessage, upsertConversation } from "@/lib/whatsapp/store";

// Staging and `next dev` only: creates a new round of test chats, one per
// sample case (lib/whatsapp/sample-chats.ts), and queues the agent for each.
// Earlier rounds and their ratings are kept. Cases with booking requests get
// test requests (guest name SAMPLE_GUEST_NAME) for the chat's number, so the
// agent finds them like a real guest's. Nothing goes to WhatsApp: sample
// numbers start with "sim-".
export async function POST() {
  if (!simulatorEnabled()) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!(await getAdminUserOrNull())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const db = getSupabaseServiceClient();
  const { data: existing, error } = await db
    .from("whatsapp_conversations")
    .select("wa_phone")
    .like("wa_phone", `${SAMPLE_PHONE_PREFIX}%`);
  if (error) {
    console.error("WhatsApp sample chats: reading rounds failed:", error.message);
    return NextResponse.json({ error: "samples_failed" }, { status: 500 });
  }
  const round = nextSampleRound((existing ?? []).map((r) => r.wa_phone as string));
  const chats = sampleChats(round);
  const now = Date.now();
  const { data: rooms, error: roomsError } = await db.from("rooms").select("id, slug, name");
  if (roomsError) {
    console.error("WhatsApp sample chats: reading rooms failed:", roomsError.message);
    return NextResponse.json({ error: "samples_failed" }, { status: 500 });
  }
  try {
    for (const chat of chats) {
      const at = new Date(now);
      const id = await upsertConversation(chat.waPhone, chat.profileName, at);
      if (chat.menOnlyState) {
        const { error: stateError } = await db
          .from("whatsapp_conversations")
          .update({ men_only_state: chat.menOnlyState })
          .eq("id", id);
        if (stateError) throw new Error(stateError.message);
      }
      let linkedId: string | null = null;
      for (const [i, b] of chat.bookings.entries()) {
        const room = (rooms ?? []).find((r) => r.name === b.roomName) ?? (rooms ?? [])[0];
        const { data: row, error: bookingError } = await db
          .from("booking_requests")
          .insert({
            guest_name: SAMPLE_GUEST_NAME,
            guest_email: "sample@example.com",
            room_id: room?.id ?? null,
            room_slug: room?.slug ?? "economy-room",
            check_in_date: b.checkIn,
            check_out_date: b.checkOut,
            estimated_total: b.estimatedTotal,
            bedding_prepaid: b.beddingPrepaid,
            status: b.status,
            whatsapp_number: `+${chat.waPhone}`,
            notes: `WhatsApp 샘플 대화용 (${chat.profileName})`,
            created_at: b.createdAt ?? new Date(now - (i + 1) * 3_600_000).toISOString(),
          })
          .select("id")
          .single();
        if (bookingError) throw new Error(bookingError.message);
        if (b.linked) linkedId = row.id as string;
      }
      if (linkedId) {
        const { error: linkError } = await db
          .from("whatsapp_conversations")
          .update({ booking_request_id: linkedId })
          .eq("id", id);
        if (linkError) throw new Error(linkError.message);
      }
      // Earlier messages a minute apart, already answered.
      for (const [i, m] of chat.history.entries()) {
        const fromGuest = m.from === "guest";
        await insertMessage({
          conversationId: id,
          waMessageId: simMessageId(),
          direction: fromGuest ? "in" : "out",
          sender: m.from,
          messageType: "text",
          body: m.text,
          sentAt: new Date(now - (chat.history.length - i + 1) * 60_000),
          handled: true,
        });
      }
      for (const [i, text] of chat.messages.entries()) {
        const { type, body } = sampleMessageType(text);
        await insertMessage({
          conversationId: id,
          waMessageId: simMessageId(),
          direction: "in",
          sender: "guest",
          messageType: type,
          body,
          sentAt: new Date(now + i * 1000),
        });
      }
      await scheduleRun(id);
    }
  } catch (e) {
    console.error("WhatsApp sample chats failed:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "samples_failed" }, { status: 500 });
  }
  return NextResponse.json({ created: chats.length, round });
}
