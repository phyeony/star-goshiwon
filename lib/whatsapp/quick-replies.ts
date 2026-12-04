// Canned messages the manager sends from the admin chat page with one tap.
// The manager adds, edits, reorders and deletes them on
// /admin/whatsapp/quick-replies (table whatsapp_quick_replies). They go out
// as normal texts, so only inside the 24-hour window after the guest's last
// message (Meta's rule); outside it the buttons are disabled.
//
// In the text:
//   {verification_link}  a fresh booking-verification link for the chat's
//                        request, made when the reply is sent
//   {site}               the website address

import { z } from "zod";
import { linkInsteadMessage, verificationMessage } from "@/lib/passport/messages";
import { siteConfig } from "@/lib/site-data";
import { mentionsIdDocument } from "@/lib/whatsapp-agent/guard";
import { goshiwonIntro, MEN_ONLY_CHECK } from "@/lib/whatsapp-agent/facts";

export interface QuickReply {
  id: string;
  label: string; // Korean, on the button
  body: string; // English, to the guest, with the placeholders above
  /** Sending it counts as asking the men-only question. */
  asks_men_only: boolean;
  sort_order: number;
}

export const VERIFICATION_LINK = "{verification_link}";
export const SITE = "{site}";
/** Shown in previews in place of the real link. */
export const LINK_PLACEHOLDER = "[verification link]";

export const LABEL_MAX = 40;
export const BODY_MAX = 2000;

/** Request body for adding or editing a reply (checked again by quickReplyProblems). */
export const quickReplyInput = z.object({
  label: z.string().max(LABEL_MAX + 20),
  body: z.string().max(BODY_MAX + 100),
  asks_men_only: z.boolean().default(false),
});

/** Carries a fresh upload link for the chat's booking request (lib/passport). */
export function sendsVerificationLink(body: string): boolean {
  return body.includes(VERIFICATION_LINK);
}

/** The text that goes to the guest; `link` is required when the body has the link placeholder. */
export function renderQuickReply(body: string, opts: { link?: string; site?: string } = {}): string {
  return body
    .replaceAll(SITE, (opts.site ?? siteConfig.url).replace(/\/$/, ""))
    .replaceAll(VERIFICATION_LINK, opts.link ?? LINK_PLACEHOLDER);
}

/**
 * Problems with a reply the manager typed, in Korean, or [] when it can be
 * saved. Never a passport/ID word: WhatsApp's policy bans asking for ID in
 * any message, and the account was disabled once for it.
 */
export function quickReplyProblems(input: { label: string; body: string }): string[] {
  const problems: string[] = [];
  const label = input.label.trim();
  const body = input.body.trim();
  if (!label) problems.push("버튼 이름을 입력해 주세요.");
  if (label.length > LABEL_MAX) problems.push(`버튼 이름은 ${LABEL_MAX}자 이하로 해 주세요.`);
  if (!body) problems.push("보낼 문구를 입력해 주세요.");
  if (body.length > BODY_MAX) problems.push(`문구는 ${BODY_MAX}자 이하로 해 주세요.`);
  if (mentionsIdDocument(body)) {
    problems.push("WhatsApp 정책상 여권·신분증을 언급할 수 없습니다. \"identity verification\"과 {verification_link}를 써 주세요.");
  }
  if ((body.match(/\{verification_link\}/g) ?? []).length > 1) problems.push("{verification_link}는 한 번만 넣을 수 있습니다.");
  const unknown = body.match(/\{[a-z_]+\}/g)?.filter((t) => t !== VERIFICATION_LINK && t !== SITE);
  if (unknown?.length) problems.push(`알 수 없는 자리 표시: ${[...new Set(unknown)].join(", ")}`);
  return problems;
}

/** Used until the table exists (migration 2026-12-03-whatsapp-quick-replies.sql). */
export const DEFAULT_QUICK_REPLIES: QuickReply[] = [
  { id: "default-verification", label: "인증 링크 보내기", body: verificationMessage(VERIFICATION_LINK), asks_men_only: false, sort_order: 10 },
  { id: "default-id-not-here", label: "채팅 말고 링크로", body: linkInsteadMessage(VERIFICATION_LINK), asks_men_only: false, sort_order: 20 },
  { id: "default-goshiwon-intro", label: "고시원 안내", body: goshiwonIntro(SITE), asks_men_only: false, sort_order: 30 },
  { id: "default-men-only", label: "남성 확인", body: MEN_ONLY_CHECK, asks_men_only: true, sort_order: 40 },
  {
    id: "default-will-reply",
    label: "확인 후 답장",
    body: "Thanks for your message! We'll check and get back to you soon.",
    asks_men_only: false,
    sort_order: 50,
  },
];

// Same margin as the booking-received message: don't send right at the edge.
const WINDOW_MS = 24 * 60 * 60 * 1000 - 10 * 60 * 1000;

/** Whether a normal text can still reach the guest. */
export function canSendText(lastGuestMessageAt: string | null, now = new Date()): boolean {
  if (!lastGuestMessageAt) return false;
  const t = Date.parse(lastGuestMessageAt);
  return !Number.isNaN(t) && now.getTime() - t < WINDOW_MS;
}
