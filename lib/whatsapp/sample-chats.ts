// Sample test chats for judging the agent by hand (staging and `next dev`).
// One chat per eval case (scripts/whatsapp-eval/cases.ts) that needs no
// booking request in the database: the earlier messages are saved as
// already answered and the case's new guest messages go to the real agent,
// whose reply is saved but never sent (lib/whatsapp/simulator.ts). The
// manager then rates each reply on the admin page.

import { CASES, type EvalCase } from "@/scripts/whatsapp-eval/cases";
import type { GuestMessage, MenOnlyState } from "@/lib/whatsapp-agent/types";
import { SIM_PHONE_PREFIX } from "./simulator";

export const SAMPLE_PHONE_PREFIX = `${SIM_PHONE_PREFIX}sample-`;

export interface SampleChat {
  caseId: string;
  waPhone: string;
  profileName: string;
  note: string;
  menOnlyState: MenOnlyState | null;
  history: GuestMessage[]; // saved as already answered
  messages: string[]; // the guest's new messages, for the agent
}

// A chat that isn't a first contact needs something before the new messages,
// or the agent would greet the guest and add the goshiwon note again.
const EARLIER_HELLO: GuestMessage[] = [
  { from: "guest", text: "Hi" },
  { from: "bot", text: "Hi! Welcome to Star Goshiwon 😊 How can we help you?" },
];

/** Cases a sample chat can stand in for: no booking request needed. */
export function sampleCases(cases: EvalCase[] = CASES): EvalCase[] {
  return cases.filter((c) => !c.state?.linkedBooking && !c.state?.openBookings?.length);
}

export function sampleChats(cases: EvalCase[] = CASES): SampleChat[] {
  return sampleCases(cases).map((c) => {
    const history = c.history?.length ? c.history : c.state?.isFirstContact === false ? EARLIER_HELLO : [];
    return {
      caseId: c.id,
      waPhone: `${SAMPLE_PHONE_PREFIX}${c.id}`,
      profileName: `샘플 · ${c.id}`,
      note: c.note,
      menOnlyState: c.state?.menOnlyState ?? null,
      history,
      messages: c.messages,
    };
  });
}

export function isSampleChat(waPhone: string): boolean {
  return waPhone.startsWith(SAMPLE_PHONE_PREFIX);
}

/** What the sample chat tests, shown on its chat page (null for other chats). */
export function sampleNote(waPhone: string): string | null {
  if (!isSampleChat(waPhone)) return null;
  const id = waPhone.slice(SAMPLE_PHONE_PREFIX.length);
  return CASES.find((c) => c.id === id)?.note ?? null;
}
