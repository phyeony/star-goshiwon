import type { WhatsAppEvent } from "./payload";
import { MANAGER_PAUSE_MS } from "./process";
import { scheduleRun } from "./runtime";
import { insertMessage, isUnansweredGuestMessage, pauseForManager, upsertConversation } from "./store";

// Saves webhook events (from Meta or YCloud) and queues the agent for chats
// with new guest messages. A manager's message from the WhatsApp Business app
// pauses the agent in that chat.
export async function handleInboundEvents(events: WhatsAppEvent[]): Promise<void> {
  const toRun = new Set<string>();

  for (const event of events) {
    const conversationId = await upsertConversation(
      event.waPhone,
      event.kind === "guest_message" ? event.profileName : "",
      event.sentAt,
    );
    const isNew = await insertMessage({
      conversationId,
      waMessageId: event.waMessageId,
      direction: event.kind === "guest_message" ? "in" : "out",
      sender: event.kind === "guest_message" ? "guest" : "manager",
      messageType: event.messageType,
      body: event.body,
      sentAt: event.sentAt,
      handled: event.kind === "manager_echo",
    });
    if (!isNew) {
      // Sent again by the provider: already saved. If it was never answered
      // (the job got lost), queue the chat again.
      if (event.kind === "guest_message" && (await isUnansweredGuestMessage(event.waMessageId))) {
        toRun.add(conversationId);
      }
      continue;
    }

    if (event.kind === "manager_echo") {
      await pauseForManager(conversationId, new Date(Date.now() + MANAGER_PAUSE_MS));
    } else {
      toRun.add(conversationId);
    }
  }

  for (const conversationId of toRun) await scheduleRun(conversationId);
}
