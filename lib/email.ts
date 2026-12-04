import { siteConfig } from "./site-data";
import { goshiwonIntro } from "./whatsapp-agent/facts";
import { bookingWhatsAppUrl } from "./whatsapp-link";
import {
  formatUSD,
  formatApproxKRW,
  DEPOSIT_USD,
  type PricingBreakdown,
} from "./pricing";
import { wrapEmailHtml } from "./email-html";
import { storeTestEmail } from "./test-email-outbox";

export { wrapEmailHtml, textToEmailHtml } from "./email-html";

interface BookingEmailData {
  guest_name: string;
  guest_email: string;
  room_name: string;
  check_in_date: string;
  check_out_date: string;
  guest_count: number;
  estimated_total: number;
  bedding_prepaid: boolean;
  notes: string;
  breakdown: PricingBreakdown;
  /** Guest's identity verification link (lib/passport); guest email only. */
  verify_url?: string | null;
  /** For the email log (admin request page). */
  request_id?: string | null;
  /** False when the guest ticked "I don't use WhatsApp": no WhatsApp button. */
  has_whatsapp?: boolean;
}

// "Now or later" verification block and the goshiwon note in the guest's
// confirmation email (owner's choices, 2026-11-26).
function stepBadgeHtml(n: number, color: string): string {
  return `<span style="display: inline-block; width: 26px; height: 26px; line-height: 26px; border-radius: 13px; background-color: ${color}; color: #ffffff; text-align: center; font-size: 14px; font-weight: 700; margin-right: 10px; vertical-align: middle;">${n}</span>`;
}

function verifyBlockHtml(url: string, step?: number): string {
  return `<div style="background-color: #eef2ff; border: 1px solid #c7d2fe; border-radius: 12px; padding: 20px; margin: 16px 0;">
      <p style="margin: 0 0 6px; font-size: 17px; font-weight: 600; color: #312e81;">${step ? stepBadgeHtml(step, "#4f46e5") : ""}<span style="vertical-align: middle;">Finish your identity verification</span></p>
      <p style="margin: 0 0 10px;"><span style="display: inline-block; border: 1px solid #c7d2fe; background-color: #ffffff; border-radius: 999px; padding: 2px 10px; font-size: 12px; font-weight: 600; color: #4338ca;">Now or later</span></p>
      <p style="margin: 0 0 14px; font-size: 14px; color: #3730a3;">We need it before we can approve your booking. You can do it now, or later once your questions are answered. It takes about a minute.</p>
      <a href="${url}" style="display: inline-block; background-color: #4f46e5; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 10px 16px; border-radius: 8px;">Complete identity verification</a>
    </div>`;
}

function whatsappBlockHtml(url: string, step?: number): string {
  return `<div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 20px; margin: 16px 0;">
      <p style="margin: 0 0 6px; font-size: 17px; font-weight: 600; color: #14532d;">${step ? stepBadgeHtml(step, "#16a34a") : ""}<span style="vertical-align: middle;">Message us on WhatsApp</span></p>
      <p style="margin: 0 0 14px; font-size: 14px; color: #166534;">To finish your booking, message us on WhatsApp. Your request details are already filled in.</p>
      <a href="${url}" style="display: inline-block; background-color: #16a34a; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 15px; padding: 12px 18px; border-radius: 8px;">Contact us on WhatsApp</a>
    </div>`;
}

/** Next steps, in the same order and wording as the request success page. */
function nextStepsHtml(data: BookingEmailData): string {
  const wa = bookingWhatsAppUrl(data);
  if (data.has_whatsapp === false) {
    return `${data.verify_url ? verifyBlockHtml(data.verify_url) : ""}
    <p style="margin: 16px 0; font-size: 15px; line-height: 1.6;">We'll contact you by email about availability, payment, and any questions about your stay. Just reply to this email if you have questions.</p>
    <p style="margin: 16px 0; font-size: 14px; line-height: 1.6; color: #374151;">Have WhatsApp after all? <a href="${wa}" style="color: #15803d;">Message us on WhatsApp</a> and we can help you faster.</p>`;
  }
  if (!data.verify_url) return whatsappBlockHtml(wa);
  return `<p style="margin: 24px 0 0; font-size: 16px; font-weight: 600; color: #374151;">Two steps to finish your booking:</p>
    ${whatsappBlockHtml(wa, 1)}
    ${verifyBlockHtml(data.verify_url, 2)}`;
}

function notConfirmedHtml(data: BookingEmailData): string {
  const body =
    data.has_whatsapp === false
      ? `We will review availability and respond via email within ${siteConfig.responseTime}.`
      : `We'll confirm it after we chat on WhatsApp and your verification is done. We'll also email you updates.`;
  return `<div style="background-color: #fef3c7; border: 1px solid #fcd34d; border-radius: 8px; padding: 12px 16px; margin: 20px 0;">
      <p style="margin: 0; font-size: 14px; color: #92400e;"><strong>This is not a confirmed booking yet.</strong> ${body}</p>
    </div>`;
}

function goshiwonNoteHtml(): string {
  return goshiwonIntro(siteConfig.url)
    .split("\n\n")
    .map((p) => `<p style="margin: 0 0 16px; font-size: 14px; line-height: 1.6; color: #374151;">${p.replace(siteConfig.url + "/guides/what-is-a-goshiwon", `<a href="${siteConfig.url}/guides/what-is-a-goshiwon" style="color: #4f46e5;">${siteConfig.url}/guides/what-is-a-goshiwon</a>`)}</p>`)
    .join("\n");
}

interface PaymentLinkEmailData {
  guest_name: string;
  guest_email: string;
  room_name: string;
  check_in_date: string;
  check_out_date: string;
  guest_count: number;
  estimated_total: number;
  payment_url: string;
  payment_expires_at: string;
  request_id?: string | null;
}

function renderRateRowsHtml(b: PricingBreakdown) {
  const rows: string[] = [];
  if (b.nights > 0) {
    rows.push(
      `<tr><td style="padding: 6px 0; color: #6b7280;">${b.nights} night${b.nights > 1 ? "s" : ""} × ${formatUSD(b.nightlyRate)}</td><td style="padding: 6px 0; text-align: right; font-weight: 600;">${formatUSD(b.nightsSubtotal)}</td></tr>`,
    );
  }
  if (b.totalSaving > 0) {
    rows.push(
      `<tr><td style="padding: 6px 0; color: #15803d;">${b.savingLabel}</td><td style="padding: 6px 0; text-align: right; font-weight: 600; color: #15803d;">−${formatUSD(b.totalSaving)}</td></tr>`,
    );
  }
  return rows.join("");
}

function renderRateLinesText(b: PricingBreakdown, savingLabel?: string) {
  const lines: string[] = [];
  if (b.nights > 0) {
    lines.push(
      `- ${b.nights} night${b.nights > 1 ? "s" : ""} × ${formatUSD(b.nightlyRate)}: ${formatUSD(b.nightsSubtotal)}`,
    );
  }
  if (b.totalSaving > 0) {
    lines.push(
      `- ${savingLabel ?? b.savingLabel}: −${formatUSD(b.totalSaving)}`,
    );
  }
  return lines.join("\n");
}

function renderRateRowsHtmlKo(b: PricingBreakdown) {
  const rows: string[] = [];
  if (b.nights > 0) {
    rows.push(
      `<tr><td style="padding: 6px 0; color: #6b7280;">${b.nights}박 × ${formatUSD(b.nightlyRate)}</td><td style="padding: 6px 0; font-weight: 600;">${formatUSD(b.nightsSubtotal)}</td></tr>`,
    );
  }
  if (b.totalSaving > 0) {
    rows.push(
      `<tr><td style="padding: 6px 0; color: #15803d;">장기 숙박 할인</td><td style="padding: 6px 0; font-weight: 600; color: #15803d;">−${formatUSD(b.totalSaving)}</td></tr>`,
    );
  }
  return rows.join("");
}

function renderRateLinesTextKo(b: PricingBreakdown) {
  const lines: string[] = [];
  if (b.nights > 0) {
    lines.push(
      `- ${b.nights}박 × ${formatUSD(b.nightlyRate)}: ${formatUSD(b.nightsSubtotal)}`,
    );
  }
  if (b.totalSaving > 0) {
    lines.push(`- 장기 숙박 할인: −${formatUSD(b.totalSaving)}`);
  }
  return lines.join("\n");
}

function formatTotal(amount: number) {
  return `${formatUSD(amount)} (${formatApproxKRW(amount)})`;
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || "465");
  const username = process.env.SMTP_USER;
  const password = process.env.SMTP_PASS;

  if (!host || !username || !password) {
    return null;
  }

  return {
    host,
    port,
    secure: port === 465,
    credentials: { username, password },
    authType: "plain" as const,
  };
}

function parseFromAddress(): { name?: string; email: string } {
  const raw = process.env.FROM_EMAIL;
  if (raw) {
    const match = raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
    if (match) return { name: match[1] || undefined, email: match[2] };
    return { email: raw };
  }
  return { name: "Seoul Goshiwon By Star Goshiwon", email: siteConfig.email };
}

const fromAddress = parseFromAddress();
const adminEmail = process.env.ADMIN_EMAIL || "stargoshiwon.seoul@gmail.com";

export function buildGuestConfirmationHtml(data: BookingEmailData) {
  const inner = `
    <p style="font-size: 16px; margin-top: 0;">Hi ${data.guest_name},</p>
    <p style="margin-top: 16px; font-size: 16px;">Thank you for your booking request! We have received it and will review availability shortly.</p>
    <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin: 20px 0;">
      <h2 style="font-size: 16px; margin: 0 0 12px; color: #374151;">Request Summary</h2>
      <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
        <tr><td style="padding: 6px 0; color: #6b7280;">Room</td><td style="padding: 6px 0; text-align: right; font-weight: 600;">${data.room_name}</td></tr>
        <tr><td style="padding: 6px 0; color: #6b7280;">Check-in</td><td style="padding: 6px 0; text-align: right; font-weight: 600;">${data.check_in_date}</td></tr>
        <tr><td style="padding: 6px 0; color: #6b7280;">Check-out</td><td style="padding: 6px 0; text-align: right; font-weight: 600;">${data.check_out_date}</td></tr>
        <tr><td style="padding: 6px 0; color: #6b7280;">Guests</td><td style="padding: 6px 0; text-align: right; font-weight: 600;">${data.guest_count}</td></tr>
        <tr><td colspan="2" style="padding: 8px 0 0;"><div style="border-top: 1px solid #e5e7eb;"></div></td></tr>
        ${renderRateRowsHtml(data.breakdown)}
        ${data.bedding_prepaid ? `<tr><td style="padding: 6px 0; color: #6b7280;">Bedding set</td><td style="padding: 6px 0; text-align: right; font-weight: 600;">$15 prepaid</td></tr>` : ""}
        <tr><td style="padding: 6px 0; color: #6b7280;">Refundable deposit</td><td style="padding: 6px 0; text-align: right; font-weight: 600;">${formatUSD(DEPOSIT_USD)} prepaid</td></tr>
        <tr style="border-top: 1px solid #e5e7eb;"><td style="padding: 10px 0 6px; color: #6b7280; font-weight: 600;">Total to prepay</td><td style="padding: 10px 0 6px; text-align: right; font-weight: 700; font-size: 16px;">${formatTotal(data.estimated_total)}</td></tr>
      </table>
      <p style="margin: 8px 0 0; font-size: 12px; color: #6b7280;">The ${formatUSD(DEPOSIT_USD)} deposit is refunded via PayPal at the end of your stay if the room is left undamaged.</p>
      ${data.notes ? `<p style="margin: 12px 0 0; padding-top: 12px; border-top: 1px solid #e5e7eb; font-size: 14px; color: #6b7280;"><strong>Your message:</strong> ${data.notes}</p>` : ""}
    </div>

    ${nextStepsHtml(data)}

    ${notConfirmedHtml(data)}

    ${goshiwonNoteHtml()}

    <p style="margin: 16px 0; font-size: 13px; line-height: 1.6; color: #6b7280;">By submitting this request and completing the PayPal payment, you reaffirm the <a href="${siteConfig.url}/policies" style="color: #4f46e5;">booking &amp; house policies</a>, including the men-only restriction, 7-day minimum stay, and cancellation terms.</p>


    <p style="font-size: 16px; margin-top: 24px;">
      Best regards,<br />
      <strong>Seoul Goshiwon by Star Goshiwon</strong><br />
      <span style="color: #6b7280;">${siteConfig.address}</span><br />
      <a href="mailto:${siteConfig.email}" style="color: #4f46e5;">${siteConfig.email}</a>
    </p>`;

  return wrapEmailHtml(inner);
}

export function buildGuestConfirmationText(data: BookingEmailData) {
  return `Hi ${data.guest_name},

Thank you for your booking request at Seoul Goshiwon by Star Goshiwon!

Request Summary:
- Room: ${data.room_name}
- Check-in: ${data.check_in_date}
- Check-out: ${data.check_out_date}
- Guests: ${data.guest_count}

Price breakdown:
${renderRateLinesText(data.breakdown)}${data.bedding_prepaid ? `\n- Bedding set: $15 prepaid` : ""}
- Refundable deposit: ${formatUSD(DEPOSIT_USD)} prepaid (refunded via PayPal at end of stay)
- Total to prepay: ${formatTotal(data.estimated_total)}
${data.notes ? `\n- Your message: ${data.notes}` : ""}

${nextStepsText(data)}

By submitting this request and completing the PayPal payment, you reaffirm the booking & house policies (men-only, 7-day minimum, cancellation terms): ${siteConfig.url}/policies

${goshiwonIntro(siteConfig.url)}

Best regards,
Seoul Goshiwon by Star Goshiwon
${siteConfig.email}`;
}

function nextStepsText(data: BookingEmailData): string {
  const wa = bookingWhatsAppUrl(data);
  const verify = (n: string) =>
    data.verify_url
      ? `${n}Finish your identity verification (now or later)\nWe need it before we can approve your booking. You can do it now, or later once your questions are answered. It takes about a minute.\n${data.verify_url}\n\n`
      : "";
  if (data.has_whatsapp === false) {
    return `${verify("")}We'll contact you by email about availability, payment, and any questions. Just reply to this email if you have questions.

Have WhatsApp after all? Message us there and we can help you faster:
${wa}

THIS IS NOT A CONFIRMED BOOKING YET. We will review availability and respond via email within ${siteConfig.responseTime}.`;
  }
  const steps = data.verify_url;
  return `${steps ? "Two steps to finish your booking:\n\n1. " : ""}Message us on WhatsApp
To finish your booking, message us on WhatsApp. Your request details are already filled in.
${wa}

${verify(steps ? "2. " : "")}THIS IS NOT A CONFIRMED BOOKING YET. We'll confirm it after we chat on WhatsApp and your verification is done. We'll also email you updates.`;
}

/** Subject line; guests who gave a WhatsApp number are pointed at the two steps. */
export function guestConfirmationSubject(data: BookingEmailData): string {
  return data.has_whatsapp === false
    ? "Your booking request has been received — Seoul Goshiwon by Star Goshiwon"
    : "Request received: 2 steps to finish your booking — Seoul Goshiwon by Star Goshiwon";
}

export async function sendGuestConfirmation(data: BookingEmailData) {
  const subject = guestConfirmationSubject(data);
  const html = buildGuestConfirmationHtml(data);
  const text = buildGuestConfirmationText(data);
  await sendEmail(data.guest_email, subject, text, html, { kind: "booking_received", requestId: data.request_id });
}

export async function sendAdminNotification(data: BookingEmailData) {
  const subject = `새로운 예약 요청 - ${data.guest_name}님`;

  const html = `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; color: #1f2937;">
  <h2 style="margin: 0 0 16px;">새로운 예약 요청</h2>
  <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
    <tr><td style="padding: 6px 0; color: #6b7280;">고객명</td><td style="padding: 6px 0; font-weight: 600;">${data.guest_name}</td></tr>
    <tr><td style="padding: 6px 0; color: #6b7280;">이메일</td><td style="padding: 6px 0;"><a href="mailto:${data.guest_email}">${data.guest_email}</a></td></tr>
    <tr><td style="padding: 6px 0; color: #6b7280;">객실</td><td style="padding: 6px 0; font-weight: 600;">${data.room_name}</td></tr>
    <tr><td style="padding: 6px 0; color: #6b7280;">체크인</td><td style="padding: 6px 0;">${data.check_in_date}</td></tr>
    <tr><td style="padding: 6px 0; color: #6b7280;">체크아웃</td><td style="padding: 6px 0;">${data.check_out_date}</td></tr>
    <tr><td style="padding: 6px 0; color: #6b7280;">인원</td><td style="padding: 6px 0;">${data.guest_count}명</td></tr>
    <tr><td colspan="2" style="padding: 8px 0 0;"><div style="border-top: 1px solid #e5e7eb;"></div></td></tr>
    ${renderRateRowsHtmlKo(data.breakdown)}
    ${data.bedding_prepaid ? `<tr><td style="padding: 6px 0; color: #6b7280;">침구 세트</td><td style="padding: 6px 0;">$15 선결제</td></tr>` : ""}
    <tr><td style="padding: 6px 0; color: #6b7280;">보증금 (환불)</td><td style="padding: 6px 0;">${formatUSD(DEPOSIT_USD)} 선결제</td></tr>
    <tr style="border-top: 1px solid #e5e7eb;"><td style="padding: 10px 0 6px; color: #6b7280;">총 선결제 금액</td><td style="padding: 10px 0 6px; font-weight: 700; font-size: 16px;">${formatTotal(data.estimated_total)}</td></tr>
  </table>
  ${data.notes ? `<p style="margin: 16px 0 0; padding: 12px; background: #f9fafb; border-radius: 8px; font-size: 14px;"><strong>고객 메시지:</strong> ${data.notes}</p>` : ""}
  <p style="margin-top: 20px;"><a href="${siteConfig.url}/admin/requests" style="display: inline-block; background: #4f46e5; color: #fff; padding: 10px 20px; border-radius: 8px; text-decoration: none; font-size: 14px; font-weight: 600;">대시보드에서 확인하기</a></p>
</div>`.trim();

  const text = `새로운 예약 요청이 접수되었습니다.

고객명: ${data.guest_name}
이메일: ${data.guest_email}
객실: ${data.room_name}
체크인: ${data.check_in_date}
체크아웃: ${data.check_out_date}
인원: ${data.guest_count}명

요금 내역:
${renderRateLinesTextKo(data.breakdown)}${data.bedding_prepaid ? `\n- 침구 세트: $15 선결제` : ""}
- 보증금 (환불): ${formatUSD(DEPOSIT_USD)} 선결제 (체크아웃 시 PayPal로 환불)
- 총 선결제 금액: ${formatTotal(data.estimated_total)}
${data.notes ? `\n고객 메시지: ${data.notes}` : ""}

확인하기: ${siteConfig.url}/admin/requests`;

  await sendEmail(adminEmail, subject, text, html, { kind: "admin_new_request", requestId: data.request_id });
}

export async function sendPaymentLinkEmail(data: PaymentLinkEmailData) {
  const deadline = new Date(data.payment_expires_at).toLocaleString("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
  const subject =
    "Your booking request is approved — review and pay to confirm";
  const html = wrapEmailHtml(`
    <h1 style="font-size: 22px; margin: 0 0 16px;">Your booking request is approved</h1>
    <p>Hi ${data.guest_name},</p>
    <p>Good news — your request for <strong>${data.room_name}</strong> has been approved. To confirm your booking, please review the details on our website and complete payment before <strong>${deadline}</strong>.</p>
    <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin: 20px 0;">
      <p style="margin: 0 0 8px;"><strong>Room:</strong> ${data.room_name}</p>
      <p style="margin: 0 0 8px;"><strong>Dates:</strong> ${data.check_in_date} to ${data.check_out_date}</p>
      <p style="margin: 0 0 8px;"><strong>Guests:</strong> ${data.guest_count}</p>
      <p style="margin: 0;"><strong>Total to prepay:</strong> ${formatTotal(data.estimated_total)}</p>
    </div>
    <p style="margin: 24px 0;">
      <a href="${data.payment_url}" style="display: inline-block; background: #4f46e5; color: #ffffff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: 700;">Review and pay securely</a>
    </p>
    <p style="font-size: 13px; color: #6b7280;">This button opens the booking summary on our website first. From there, you can continue to PayPal. PayPal may offer card checkout without a PayPal account, depending on your location, account settings, and PayPal risk checks.</p>
    <p>This booking is not confirmed until payment is completed.</p>
    <p>Best regards,<br /><strong>Seoul Goshiwon by Star Goshiwon</strong></p>
  `);

  const text = `Hi ${data.guest_name},

Your booking request for ${data.room_name} has been approved.

Dates: ${data.check_in_date} to ${data.check_out_date}
Guests: ${data.guest_count}
Total to prepay: ${formatTotal(data.estimated_total)}

Please review your booking details and complete payment before ${deadline} to confirm your booking:
${data.payment_url}

This link opens the booking summary on our website first. From there, you can continue to PayPal. PayPal may offer card checkout without a PayPal account, depending on your location, account settings, and PayPal risk checks.

This booking is not confirmed until payment is completed.

Best regards,
Seoul Goshiwon by Star Goshiwon`;

  await sendEmail(data.guest_email, subject, text, html, { kind: "payment_link", requestId: data.request_id });
}

export async function sendPaymentConfirmedEmail(
  data: Omit<PaymentLinkEmailData, "payment_url" | "payment_expires_at">,
) {
  const subject = "Your booking is confirmed — Seoul Goshiwon by Star Goshiwon";
  const html = wrapEmailHtml(`
    <h1 style="font-size: 22px; margin: 0 0 16px;">Your booking is confirmed</h1>
    <p>Hi ${data.guest_name},</p>
    <p>We have received your payment and your booking is now confirmed.</p>
    <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin: 20px 0;">
      <p style="margin: 0 0 8px;"><strong>Room:</strong> ${data.room_name}</p>
      <p style="margin: 0 0 8px;"><strong>Dates:</strong> ${data.check_in_date} to ${data.check_out_date}</p>
      <p style="margin: 0 0 8px;"><strong>Guests:</strong> ${data.guest_count}</p>
      <p style="margin: 0;"><strong>Paid:</strong> ${formatTotal(data.estimated_total)}</p>
    </div>
    <p>We will follow up by email with check-in details.</p>
    <p>Best regards,<br /><strong>Seoul Goshiwon by Star Goshiwon</strong></p>
  `);

  const text = `Hi ${data.guest_name},

We have received your payment and your booking is now confirmed.

Room: ${data.room_name}
Dates: ${data.check_in_date} to ${data.check_out_date}
Guests: ${data.guest_count}
Paid: ${formatTotal(data.estimated_total)}

We will follow up by email with check-in details.

Best regards,
Seoul Goshiwon by Star Goshiwon`;

  await Promise.all([
    sendEmail(data.guest_email, subject, text, html, { kind: "payment_confirmed", requestId: data.request_id }),
    sendEmail(
      adminEmail,
      `예약 확정 - ${data.guest_name}님`,
      `결제가 완료되어 예약이 확정되었습니다.

고객명: ${data.guest_name}
이메일: ${data.guest_email}
객실: ${data.room_name}
체크인: ${data.check_in_date}
체크아웃: ${data.check_out_date}
결제 금액: ${formatTotal(data.estimated_total)}

확인하기: ${siteConfig.url}/admin/requests`,
      undefined,
      { kind: "admin_payment_confirmed", requestId: data.request_id },
    ),
  ]);
}

interface RefundEmailData {
  guest_name: string;
  guest_email: string;
  room_name: string;
  refund_amount: number;
  is_deposit_refund: boolean;
  request_id?: string | null;
}

export async function sendDepositRefundEmail(data: RefundEmailData) {
  const label = data.is_deposit_refund ? "security deposit" : "booking payment";
  const subject = `Your ${label} has been refunded — Seoul Goshiwon by Star Goshiwon`;
  const html = wrapEmailHtml(`
    <h1 style="font-size: 22px; margin: 0 0 16px;">Your refund is on its way</h1>
    <p>Hi ${data.guest_name},</p>
    <p>We have refunded your ${label} of <strong>${formatTotal(data.refund_amount)}</strong> to the PayPal account used for your booking.</p>
    <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin: 20px 0;">
      <p style="margin: 0 0 8px;"><strong>Room:</strong> ${data.room_name}</p>
      <p style="margin: 0;"><strong>Refunded:</strong> ${formatTotal(data.refund_amount)}</p>
    </div>
    <p style="font-size: 13px; color: #6b7280;">PayPal will send its own refund receipt separately. Depending on your bank, it may take a few business days to appear, and the credited amount may differ slightly due to exchange-rate movement.</p>
    <p>Thank you for staying with us.</p>
    <p>Best regards,<br /><strong>Seoul Goshiwon by Star Goshiwon</strong></p>
  `);

  const text = `Hi ${data.guest_name},

We have refunded your ${label} of ${formatTotal(data.refund_amount)} to the PayPal account used for your booking.

Room: ${data.room_name}
Refunded: ${formatTotal(data.refund_amount)}

PayPal will send its own refund receipt separately. Depending on your bank, it may take a few business days to appear, and the credited amount may differ slightly due to exchange-rate movement.

Thank you for staying with us.

Best regards,
Seoul Goshiwon by Star Goshiwon`;

  await Promise.all([
    sendEmail(data.guest_email, subject, text, html, { kind: "refund", requestId: data.request_id }),
    sendEmail(
      adminEmail,
      `환불 처리됨 - ${data.guest_name}님`,
      `${data.is_deposit_refund ? "보증금" : "결제 금액"} 환불이 처리되었습니다.

고객명: ${data.guest_name}
이메일: ${data.guest_email}
객실: ${data.room_name}
환불 금액: ${formatTotal(data.refund_amount)}

확인하기: ${siteConfig.url}/admin/requests`,
      undefined,
      { kind: "admin_refund", requestId: data.request_id },
    ),
  ]);
}

export interface ReviewRequestEmailData {
  guest_name: string;
  guest_email: string;
  review_url: string;
}

export async function sendReviewRequestEmail(data: ReviewRequestEmailData) {
  const subject = "How was your stay? — Seoul Goshiwon by Star Goshiwon";
  const html = wrapEmailHtml(`
    <h1 style="font-size: 22px; margin: 0 0 16px;">How was your stay?</h1>
    <p>Hi ${data.guest_name},</p>
    <p>Thank you for staying at Star Goshiwon. We would love to hear how it went — your review helps future guests know what to expect.</p>
    <p>It takes about two minutes, and only the overall score is required.</p>
    <p style="margin: 24px 0;">
      <a href="${data.review_url}" style="display: inline-block; background: #4f46e5; color: #ffffff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: 700;">Write a review</a>
    </p>
    <p style="font-size: 13px; color: #6b7280;">This personal link can be used once and is valid for 90 days.</p>
    <p>Best regards,<br /><strong>Seoul Goshiwon by Star Goshiwon</strong></p>
  `);

  const text = `Hi ${data.guest_name},

Thank you for staying at Star Goshiwon. We would love to hear how it went — your review helps future guests know what to expect.

It takes about two minutes, and only the overall score is required:
${data.review_url}

This personal link can be used once and is valid for 90 days.

Best regards,
Seoul Goshiwon by Star Goshiwon`;

  await sendEmail(data.guest_email, subject, text, html, { kind: "review_request" });
}

/** What an email was for, so the admin pages can show whether it went out. */
export interface EmailMeta {
  kind: string;
  requestId?: string | null;
}

export interface EmailAttachment {
  filename: string;
  /** Base64-encoded file content. */
  content: string;
  mimeType: string;
}

// One row per automatic send in email_log: never the body (guest emails carry
// verification and payment links), only who, what and whether it went out.
// Emails the manager sends by hand are already in email_sends, so they pass no
// meta and aren't logged twice. Logging never breaks sending.
async function logEmail(row: {
  meta?: EmailMeta;
  to: string;
  subject: string;
  status: "sent" | "failed" | "not_configured";
  error?: string;
}) {
  if (!row.meta) return;
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    const { getSupabaseServiceClient } = await import("./supabase");
    const { error } = await getSupabaseServiceClient().from("email_log").insert({
      booking_request_id: row.meta.requestId ?? null,
      kind: row.meta.kind,
      recipient: row.to.slice(0, 500),
      subject: row.subject.slice(0, 300),
      status: row.status,
      error: row.error ? row.error.slice(0, 1000) : null,
    });
    if (error) console.error("[email] log insert failed:", error.message);
  } catch (err) {
    console.error("[email] log failed:", err);
  }
}

export async function sendEmail(
  to: string,
  subject: string,
  text: string,
  html?: string,
  meta?: EmailMeta,
  attachments?: EmailAttachment[],
) {
  if (process.env.E2E_TEST_MODE === "true") {
    storeTestEmail({ to, subject, text, html: html ?? "" });
    return;
  }

  // In local development and on the staging worker, redirect all outgoing
  // email to DEV_EMAIL_OVERRIDE so booking confirmations and admin
  // notifications can be tested without emailing real guests. Also send
  // FROM the override address so traces stay in the dev mailbox, not the
  // production sender's Sent folder. Tag the subject with the original
  // recipient so the intent is obvious in the inbox.
  let effectiveFrom = fromAddress;
  const isNonProdEnv =
    process.env.NODE_ENV === "development" || process.env.STAGING === "true";
  if (isNonProdEnv && process.env.DEV_EMAIL_OVERRIDE) {
    const originalTo = to;
    to = process.env.DEV_EMAIL_OVERRIDE;
    const tag = process.env.STAGING === "true" ? "STAGING" : "DEV";
    subject = `[${tag} → ${originalTo}] ${subject}`;
    effectiveFrom = {
      name: `Goshiwon ${tag}`,
      email: process.env.DEV_EMAIL_OVERRIDE,
    };
  }

  const config = getSmtpConfig();
  const logged = { meta, to, subject };

  if (!config) {
    await logEmail({ ...logged, status: "not_configured", error: "SMTP_HOST, SMTP_USER or SMTP_PASS is missing" });
    console.log("=== EMAIL (SMTP not configured) ===");
    console.log(`To: ${to}`);
    console.log(`Subject: ${subject}`);
    console.log(`Body:\n${text}`);
    console.log("=== END EMAIL ===");
    return;
  }

  try {
    if (process.env.NODE_ENV === "development") {
      console.log("[email] calling nodemailer sendMail", { to });
      const nodemailer = await import("nodemailer");
      const transport = nodemailer.default.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        auth: {
          user: config.credentials.username,
          pass: config.credentials.password,
        },
      });
      const info = await transport.sendMail({
        from: effectiveFrom.name
          ? `${effectiveFrom.name} <${effectiveFrom.email}>`
          : effectiveFrom.email,
        to,
        subject,
        text,
        html,
        attachments: attachments?.map((a) => ({
          filename: a.filename,
          content: a.content,
          encoding: "base64",
          contentType: a.mimeType,
        })),
      });
      console.log(`Email sent to ${to}: ${info.messageId}`);
      await logEmail({ ...logged, status: "sent" });
    } else {
      console.log("[email] calling WorkerMailer.send", { to });
      // Force the ESM build so esbuild keeps `import ... from "cloudflare:sockets"`
      // as a static import (external). The CJS build uses require() which
      // esbuild rewrites into an ESM-incompatible dynamic-require shim.
      const { WorkerMailer } = await import("worker-mailer/dist/index.mjs");
      await WorkerMailer.send(config, {
        from: effectiveFrom,
        to,
        subject,
        text,
        html,
        attachments,
      });
      console.log(`Email sent to ${to}`);
      await logEmail({ ...logged, status: "sent" });
    }
  } catch (error) {
    console.error(`Failed to send email to ${to}:`, error);
    await logEmail({ ...logged, status: "failed", error: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

function escapeHtmlKo(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface KoBookingAdminEmailData {
  request_id: string;
  guest_name: string;
  guest_phone: string;
  room_name: string;
  move_in_date: string;
  stay_months: number;
  monthly_rate_krw: number | null;
  notes: string;
}

/** Admin alert for a booking request from the Korean site (/ko). The guest
 * gets no email: they left a phone number and are answered by phone or SMS. */
export async function sendKoAdminNotification(data: KoBookingAdminEmailData) {
  const subject = `[한국어] 새 예약 요청 - ${data.guest_name}님`;
  const price =
    data.monthly_rate_krw != null
      ? `월 ${data.monthly_rate_krw.toLocaleString("ko-KR")}원`
      : "가격 미입력";
  const rows: [string, string][] = [
    ["이름", data.guest_name],
    ["휴대폰", data.guest_phone],
    ["방", `${data.room_name} (${price})`],
    ["입실 희망일", data.move_in_date],
    ["기간", `${data.stay_months}개월`],
  ];
  const adminUrl = `${siteConfig.url}/admin/requests/${data.request_id}`;
  const html = `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; color: #1f2937;">
  <h2 style="margin: 0 0 16px;">한국어 사이트 예약 요청</h2>
  <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
    ${rows
      .map(
        ([k, v]) =>
          `<tr><td style="padding: 6px 0; color: #6b7280; width: 110px;">${k}</td><td style="padding: 6px 0; font-weight: 600;">${escapeHtmlKo(v)}</td></tr>`
      )
      .join("\n    ")}
  </table>
  ${data.notes ? `<p style="margin: 16px 0 0; padding: 12px; background: #f9fafb; border-radius: 8px; font-size: 14px;"><strong>요청 사항:</strong> ${escapeHtmlKo(data.notes)}</p>` : ""}
  <p style="margin: 16px 0 0; font-size: 14px; color: #374151;">손님이 카카오톡 채널로 같은 내용을 보낼 수 있습니다. 카카오톡 채널 관리자에서 확인하고 답장해 주세요.</p>
  <p style="margin-top: 20px;"><a href="${adminUrl}" style="display: inline-block; background: #16181A; color: #fff; padding: 10px 20px; border-radius: 8px; text-decoration: none; font-size: 14px; font-weight: 600;">관리자 화면에서 보기</a></p>
</div>`.trim();
  const text = `한국어 사이트에서 예약 요청이 들어왔습니다.

${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}
${data.notes ? `\n요청 사항: ${data.notes}\n` : ""}
손님이 카카오톡 채널로 같은 내용을 보낼 수 있습니다.

관리자 화면: ${adminUrl}`;

  await sendEmail(adminEmail, subject, text, html, { kind: "admin_new_request", requestId: data.request_id });
}
