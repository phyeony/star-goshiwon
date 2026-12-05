import { z } from "zod";
import type { BookingStatus } from "@/lib/types";

// What a guest's message is about. The model labels each turn with one or
// more of these; code (decide.ts) turns the labels into send / draft / skip.
export const CATEGORIES = [
  "pricing", // rates, totals for dates, deposit, bedding
  "location", // address, directions, transport, nearby places
  "rules", // house rules, check-in/out, amenities, FAQ / policy content
  "booking_how_to", // how to request a booking, what happens next
  "availability", // "is a room free for these dates?"
  "men_only", // confirming / declining / asking about the men-only rule
  "booking_status", // "is my booking confirmed?", payment received?
  "discount", // anything beyond the published long-stay discount
  "group", // several rooms for a group
  "viewing", // seeing the room before booking
  "short_stay", // fewer than 7 nights — always declined (minimum stay rule)
  "same_day", // wants to check in today or tomorrow: answer the rest, manager checks the date
  "special_request", // early/late check-in, cash, paying in parts
  "complaint", // problems in the room, noise, broken things
  "residence_document", // residence confirmation for immigration / visa
  "media", // photo, voice note, location, document
  "smalltalk", // greetings, thanks, "ok" — nothing to answer
  "other", // not covered by the knowledge pack
] as const;
export type Category = (typeof CATEGORIES)[number];

export type MenOnlyState = "unasked" | "asked" | "confirmed" | "not_eligible";
export type BotState = "active" | "paused_by_manager" | "off";
export type Mode = "off" | "shadow" | "live";
export type MenOnlySignal = "confirmed" | "declined" | "none";

// Step 1 output: what the guest wants. No reply text here — the reply is
// written in step 2, after code has looked up prices and availability.
export const understandingSchema = z.object({
  categories: z.array(z.enum(CATEGORIES)).min(1),
  needs_human: z.boolean(),
  men_only_signal: z.enum(["confirmed", "declined", "none"]),
  guest_language: z.enum(["en", "ko", "other"]),
  room_slug: z.string().nullable(),
  check_in: z.string().nullable(), // YYYY-MM-DD
  check_out: z.string().nullable(), // YYYY-MM-DD
  reason_ko: z.string(),
  summary_ko: z.string(),
  guest_message_ko: z.string(),
});
export type Understanding = z.infer<typeof understandingSchema>;

export const replySchema = z.object({ reply: z.string() });

export interface LinkedBooking {
  status: BookingStatus;
  check_in_date: string;
  check_out_date: string;
  room_name: string | null;
  // Filled by the store; optional so older callers and tests still fit.
  id?: string;
  bedding_prepaid?: boolean;
  /** Total to prepay as shown to the guest (room + bedding if chosen + deposit). */
  estimated_total?: number;
  /** A booking-verification photo is on file for this request. */
  verified?: boolean;
  created_at?: string;
}

export interface ConversationState {
  menOnlyState: MenOnlyState;
  botState: BotState;
  // No conversation row existed before this message.
  isFirstContact: boolean;
  linkedBooking: LinkedBooking | null;
  /**
   * Every open booking request from this WhatsApp number, newest first
   * (linkedBooking is one of them). More than one: the agent asks which.
   */
  openBookings?: LinkedBooking[];
}

export interface AgentSettings {
  mode: Mode;
  // Per-category switch. A category that is off is always drafted.
  autoSend: Partial<Record<Category, boolean>>;
}

export interface GuestMessage {
  from: "guest" | "bot" | "manager";
  text: string;
  // Only guest messages since the last reply are "pending".
  pending?: boolean;
}
