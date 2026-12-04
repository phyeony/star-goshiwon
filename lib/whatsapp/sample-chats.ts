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

// ─── Rows for one round, written in a few bulk requests ───
// A Cloudflare Worker request may make only a limited number of
// subrequests (50 on the free plan), so the samples route can't write chat
// by chat. These rows go in three inserts: requests, chats, messages.

export interface SampleRows {
  bookings: Record<string, unknown>[];
  conversations: Record<string, unknown>[];
  /** conversation is the chat's wa_phone; the route swaps in its id. */
  messages: (Record<string, unknown> & { conversation: string })[];
}

export function sampleRows(
  chats: SampleChat[],
  rooms: { id: string; slug: string; name: string }[],
  now: number,
  newId: () => string = () => crypto.randomUUID(),
  newMessageId: () => string = () => `sim.${crypto.randomUUID()}`,
): SampleRows {
  const rows: SampleRows = { bookings: [], conversations: [], messages: [] };
  const handledAt = new Date(now).toISOString();
  for (const chat of chats) {
    let linkedId: string | null = null;
    for (const [i, b] of chat.bookings.entries()) {
      const room = rooms.find((r) => r.name === b.roomName) ?? rooms[0];
      const id = newId();
      if (b.linked) linkedId = id;
      rows.bookings.push({
        id,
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
      });
    }
    rows.conversations.push({
      wa_phone: chat.waPhone,
      profile_name: chat.profileName,
      last_message_at: new Date(now).toISOString(),
      men_only_state: chat.menOnlyState ?? "unasked",
      booking_request_id: linkedId,
      match_source: linkedId ? "phone" : null,
    });
    // Earlier messages a minute apart, already answered; then the new ones.
    for (const [i, m] of chat.history.entries()) {
      rows.messages.push({
        conversation: chat.waPhone,
        wa_message_id: newMessageId(),
        direction: m.from === "guest" ? "in" : "out",
        sender: m.from,
        message_type: "text",
        body: m.text,
        sent_at: new Date(now - (chat.history.length - i + 1) * 60_000).toISOString(),
        handled_at: handledAt,
      });
    }
    for (const [i, text] of chat.messages.entries()) {
      const { type, body } = sampleMessageType(text);
      rows.messages.push({
        conversation: chat.waPhone,
        wa_message_id: newMessageId(),
        direction: "in",
        sender: "guest",
        message_type: type,
        body,
        sent_at: new Date(now + i * 1000).toISOString(),
        handled_at: null,
      });
    }
  }
  return rows;
}
