// Sample test chats for judging the agent by hand (staging and `next dev`).
// One chat per eval case (scripts/whatsapp-eval/cases.ts) that needs no
// booking request in the database: the earlier messages are saved as
// already answered and the case's new guest messages go to the real agent,
// whose reply is saved but never sent (lib/whatsapp/simulator.ts). The
// manager then rates each reply on the admin page. Each press makes a new
// round (sim-sample-r2-<case>), so earlier rounds and their ratings stay for
// comparing before and after a fix.

import { CASES, type EvalCase } from "@/scripts/whatsapp-eval/cases";
import type { GuestMessage, MenOnlyState } from "@/lib/whatsapp-agent/types";
import { SIM_PHONE_PREFIX } from "./simulator";

export const SAMPLE_PHONE_PREFIX = `${SIM_PHONE_PREFIX}sample-`;

export interface SampleChat {
  caseId: string;
  round: number;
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

export function sampleChats(round: number, cases: EvalCase[] = CASES): SampleChat[] {
  return sampleCases(cases).map((c) => {
    const history = c.history?.length ? c.history : c.state?.isFirstContact === false ? EARLIER_HELLO : [];
    return {
      caseId: c.id,
      round,
      waPhone: `${SAMPLE_PHONE_PREFIX}r${round}-${c.id}`,
      profileName: `샘플 ${round}회 · ${c.id}`,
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

/** Round and case of a sample chat's number (round 0 = before rounds existed), or null. */
export function parseSamplePhone(waPhone: string): { round: number; caseId: string } | null {
  if (!isSampleChat(waPhone)) return null;
  const rest = waPhone.slice(SAMPLE_PHONE_PREFIX.length);
  const m = /^r(\d+)-(.+)$/.exec(rest);
  return m ? { round: Number(m[1]), caseId: m[2] } : { round: 0, caseId: rest };
}

/** The next round after the ones already made. */
export function nextSampleRound(existingPhones: string[]): number {
  return Math.max(0, ...existingPhones.map((p) => parseSamplePhone(p)?.round ?? 0)) + 1;
}

/** What the sample chat tests, shown on its chat page (null for other chats). */
export function sampleNote(waPhone: string): string | null {
  const parsed = parseSamplePhone(waPhone);
  if (!parsed) return null;
  return CASES.find((c) => c.id === parsed.caseId)?.note ?? null;
}
