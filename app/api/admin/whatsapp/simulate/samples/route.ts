import { NextResponse } from "next/server";
import { getAdminUserOrNull } from "@/lib/supabase-server";
import { getSupabaseServiceClient } from "@/lib/supabase";
import { scheduleRun } from "@/lib/whatsapp/runtime";
import { SAMPLE_PHONE_PREFIX, sampleChats } from "@/lib/whatsapp/sample-chats";
import { simMessageId, simulatorEnabled } from "@/lib/whatsapp/simulator";
import { insertMessage, upsertConversation } from "@/lib/whatsapp/store";

// Staging and `next dev` only: (re)creates one test chat per sample case
// (lib/whatsapp/sample-chats.ts) and queues the agent for each. Earlier
// sample chats are deleted first (messages, runs, ratings and notes go with
// them), so every press gives fresh replies to judge. Nothing goes to
// WhatsApp: sample numbers start with "sim-".
export async function POST() {
  if (!simulatorEnabled()) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!(await getAdminUserOrNull())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const db = getSupabaseServiceClient();
  const { error } = await db.from("whatsapp_conversations").delete().like("wa_phone", `${SAMPLE_PHONE_PREFIX}%`);
  if (error) {
    console.error("WhatsApp sample chats: clean-up failed:", error.message);
    return NextResponse.json({ error: "samples_failed" }, { status: 500 });
  }

  const chats = sampleChats();
  const now = Date.now();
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
        await insertMessage({
          conversationId: id,
          waMessageId: simMessageId(),
          direction: "in",
          sender: "guest",
          messageType: "text",
          body: text,
          sentAt: new Date(now + i * 1000),
        });
      }
      await scheduleRun(id);
    }
  } catch (e) {
    console.error("WhatsApp sample chats failed:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "samples_failed" }, { status: 500 });
  }
  return NextResponse.json({ created: chats.length });
}
