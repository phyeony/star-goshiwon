import { getSupabaseServiceClient } from "./supabase";

// Reads email_log (written by sendEmail in lib/email.ts). Both readers return
// [] if the table isn't there yet, so admin pages keep working before the
// migration (supabase/migrations/2026-12-03-email-log.sql) is applied.

export interface EmailLogRow {
  id: string;
  created_at: string;
  booking_request_id: string | null;
  kind: string;
  recipient: string;
  subject: string;
  status: "sent" | "failed" | "not_configured";
  error: string | null;
}

export const EMAIL_KIND_LABELS: Record<string, string> = {
  booking_received: "접수 확인 (손님)",
  admin_new_request: "새 예약 알림 (관리자)",
  payment_link: "결제 링크 (손님)",
  payment_confirmed: "예약 확정 (손님)",
  admin_payment_confirmed: "예약 확정 알림 (관리자)",
  refund: "환불 안내 (손님)",
  admin_refund: "환불 알림 (관리자)",
  review_request: "후기 요청 (손님)",
  admin_passport_uploaded: "여권 사진 도착 (관리자)",
};

export async function getEmailLogForRequest(requestId: string): Promise<EmailLogRow[]> {
  try {
    const { data, error } = await getSupabaseServiceClient()
      .from("email_log")
      .select("*")
      .eq("booking_request_id", requestId)
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) throw error;
    return (data ?? []) as EmailLogRow[];
  } catch (err) {
    console.error("email_log: load failed", err);
    return [];
  }
}

/** Emails that didn't go out in the last `days` days, newest first. */
export async function getRecentEmailFailures(days = 7): Promise<EmailLogRow[]> {
  try {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await getSupabaseServiceClient()
      .from("email_log")
      .select("*")
      .neq("status", "sent")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) throw error;
    return (data ?? []) as EmailLogRow[];
  } catch (err) {
    console.error("email_log: failures load failed", err);
    return [];
  }
}
