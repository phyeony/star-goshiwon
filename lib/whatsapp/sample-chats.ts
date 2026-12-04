// Sample test chats for judging the agent by hand (staging and `next dev`).
// One chat per eval case (scripts/whatsapp-eval/cases.ts). A case whose
// guest has booking requests gets test requests in the database for its chat
// number (guest name SAMPLE_GUEST_NAME). The earlier messages are saved as
// already answered and the case's new guest messages go to the real agent,
// whose reply is saved but never sent (lib/whatsapp/simulator.ts). The
// manager then rates each reply on the admin page. Each press makes a new
// round (sim-sample-r2-<case>), so earlier rounds and their ratings stay for
// comparing before and after a fix.

import { CASES, type EvalCase } from "@/scripts/whatsapp-eval/cases";
import type { GuestMessage, LinkedBooking, MenOnlyState } from "@/lib/whatsapp-agent/types";
import { SIM_PHONE_PREFIX } from "./simulator";

export const SAMPLE_PHONE_PREFIX = `${SIM_PHONE_PREFIX}sample-`;

/** Guest name on the test booking requests, so they're easy to spot in /admin/requests. */
export const SAMPLE_GUEST_NAME = "샘플 테스트 (WhatsApp)";

export interface SampleBooking {
  status: LinkedBooking["status"];
  roomName: string;
  checkIn: string;
  checkOut: string;
  beddingPrepaid: boolean;
  estimatedTotal: number;
  createdAt: string | null;
  /** The chat's stored link (the case's linkedBooking). */
  linked: boolean;
}

export interface SampleChat {
  caseId: string;
  round: number;
  waPhone: string;
  profileName: string;
  note: string;
  menOnlyState: MenOnlyState | null;
  history: GuestMessage[]; // saved as already answered
  messages: string[]; // the guest's new messages, for the agent
  bookings: SampleBooking[]; // test requests to create for this number
}

// A chat that isn't a first contact needs something before the new messages,
// or the agent would greet the guest and add the goshiwon note again.
const EARLIER_HELLO: GuestMessage[] = [
  { from: "guest", text: "Hi" },
  { from: "bot", text: "Hi! Welcome to Star Goshiwon 😊 How can we help you?" },
];

/** Every eval case becomes a sample chat. */
export function sampleCases(cases: EvalCase[] = CASES): EvalCase[] {
  return cases;
}

function toSampleBooking(b: LinkedBooking, linked: boolean): SampleBooking {
  return {
    status: b.status,
    roomName: b.room_name ?? "Economy Room",
    checkIn: b.check_in_date,
    checkOut: b.check_out_date,
    beddingPrepaid: b.bedding_prepaid ?? false,
    estimatedTotal: b.estimated_total ?? 0,
    createdAt: b.created_at ?? null,
    linked,
  };
}

// The eval runs as if it were this day (scripts/whatsapp-eval/run.ts TODAY).
const EVAL_TODAY = "2026-11-18";

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * The case's booking requests, once each (linkedBooking is usually also in
 * openBookings). A confirmed stay is moved by the days since EVAL_TODAY so the
 * guest is still staying when the sample runs; requests keep their dates
 * because the guest's messages name them.
 */
export function sampleBookings(c: EvalCase, today: string = new Date().toISOString().slice(0, 10)): SampleBooking[] {
  const linked = c.state?.linkedBooking ?? null;
  const open = c.state?.openBookings ?? [];
  const all = linked && !open.includes(linked) ? [linked, ...open] : open;
  const shift = Math.round((Date.parse(today) - Date.parse(EVAL_TODAY)) / 86_400_000);
  return all.map((b) => {
    const sample = toSampleBooking(b, b === linked);
    if (b.status !== "confirmed" || shift <= 0) return sample;
    return { ...sample, checkIn: addDays(sample.checkIn, shift), checkOut: addDays(sample.checkOut, shift) };
  });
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
      bookings: sampleBookings(c),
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

/** "[image]" / "[audio]" in a case stands for a media message with no text. */
export function sampleMessageType(text: string): { type: string; body: string } {
  const m = /^\[(image|audio|video|document|sticker|location)\]$/.exec(text.trim());
  return m ? { type: m[1], body: "" } : { type: "text", body: text };
}

/** What the sample chat tests, shown on its chat page (null for other chats). */
export function sampleNote(waPhone: string): string | null {
  const parsed = parseSamplePhone(waPhone);
  if (!parsed) return null;
  return CASES.find((c) => c.id === parsed.caseId)?.note ?? null;
}
