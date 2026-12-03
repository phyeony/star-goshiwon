import { siteConfig } from "./site-data";

// "Message us on WhatsApp" for a guest who just sent a booking request: the
// chat opens with their request already typed, so the manager (and the
// WhatsApp assistant) can see straight away which booking it is.
//
// wa.me/<number>?text= needs the business number. It comes from the
// server-only env var WHATSAPP_BUSINESS_NUMBER (put it in .env.*.secrets), not
// siteConfig: the repo is public and siteConfig is bundled into client
// components (header, footer), so a number there would be on every page.
// Only the success page and the confirmation email (both server-side) use it.
// Until it is set, we fall back to the business short link (an empty chat).

export interface BookingMessageData {
  guest_name: string;
  guest_email: string;
  room_name: string;
  check_in_date: string;
  check_out_date: string;
  guest_count: number;
  bedding_prepaid: boolean;
  notes?: string | null;
}

function nights(checkIn: string, checkOut: string): number {
  const ms = new Date(checkOut).getTime() - new Date(checkIn).getTime();
  return Number.isFinite(ms) ? Math.round(ms / 86_400_000) : 0;
}

export function bookingRequestMessage(d: BookingMessageData): string {
  const n = nights(d.check_in_date, d.check_out_date);
  const lines = [
    "Hi! I just sent a booking request on your website.",
    "",
    `Name: ${d.guest_name}`,
    `Email: ${d.guest_email}`,
    `Room: ${d.room_name}`,
    `Check-in: ${d.check_in_date}`,
    `Check-out: ${d.check_out_date}${n > 0 ? ` (${n} night${n > 1 ? "s" : ""})` : ""}`,
    `Guests: ${d.guest_count}`,
    `Bedding set: ${d.bedding_prepaid ? "Yes" : "No"}`,
  ];
  const notes = d.notes?.trim();
  if (notes) lines.push(`Notes: ${notes}`);
  return lines.join("\n");
}

export function whatsappChatUrl(text?: string, number: string = process.env.WHATSAPP_BUSINESS_NUMBER ?? ""): string {
  const digits = number.replace(/\D/g, "");
  if (!digits) return siteConfig.whatsapp;
  return text ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : `https://wa.me/${digits}`;
}

export function bookingWhatsAppUrl(d: BookingMessageData, number?: string): string {
  return whatsappChatUrl(bookingRequestMessage(d), number);
}
