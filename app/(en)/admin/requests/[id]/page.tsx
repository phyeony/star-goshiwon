import Link from "next/link";
import { needsVerification } from "@/lib/booking/verification-gate";
import { notFound } from "next/navigation";
import {
  getBookingRequestById,
  getEmailReceivesForRequest,
  getEmailSendsForRequest,
  getEmailTemplates,
  getRoomUnitAvailability,
} from "@/lib/queries";
import { formatUSD, formatApproxKRW } from "@/lib/pricing";
import { BookingStatusBadge } from "@/components/status-badge";
import { RequestActions } from "@/components/admin/request-actions";
import { ReviewInviteButton } from "@/components/admin/review-invite-button";
import { EmailHistory } from "@/components/admin/email-history";
import { AutoEmailLog } from "@/components/admin/auto-email-log";
import { getEmailLogForRequest } from "@/lib/email-log";
import { RoomUnitAssignment } from "@/components/admin/room-unit-assignment";
import { DocumentsCard } from "@/components/admin/documents-card";
import { getDocumentTemplates } from "@/lib/documents/queries";
import { PAYMENT_STATUS_LABELS_KO } from "@/lib/types";
import { PassportCard } from "@/components/admin/passport-card";
import { getActivePhoto, getLatestPhoto, getPassportLog } from "@/lib/passport/service";
import { chatForRequest } from "@/lib/whatsapp/admin-queries";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function RequestDetailPage({ params }: Props) {
  const { id } = await params;
  const [request, templates, emailSends, documentTemplates, autoEmails] = await Promise.all([
    getBookingRequestById(id),
    getEmailTemplates(),
    getEmailSendsForRequest(id),
    getDocumentTemplates(),
    getEmailLogForRequest(id),
  ]);
  if (!request) notFound();

  const isKo = request.locale === "ko";
  // Falls back to "no data" if the passport tables aren't migrated yet, so
  // the rest of the request page keeps working.
  const [passportActive, passportLatest, passportLog, waChat] = isKo
    ? ([null, null, [], null] as const)
    : await Promise.all([
        getActivePhoto(request.id),
        getLatestPhoto(request.id),
        getPassportLog(request.id),
        // Matched by the request's WhatsApp number, as the agent does.
        chatForRequest(request),
      ]).catch((e) => {
        console.error("passport card: load failed", e);
        return [null, null, [] as { action: string; actor: string; at: string }[], null] as const;
      });

  const emailReceives = await getEmailReceivesForRequest(
    request.id,
    request.guest_email
  );
  const roomUnitAvailability = request.room_id
    ? await getRoomUnitAvailability(
        request.room_id,
        request.check_in_date,
        request.check_out_date
      )
    : [];

  const checkIn = new Date(request.check_in_date);
  const checkOut = new Date(request.check_out_date);
  const stayDays = Math.ceil(
    (checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24)
  );

  return (
    <div>
      <div className="flex items-center gap-4 mb-8">
        <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">
          {request.guest_name}님의 예약 요청
        </h1>
        <BookingStatusBadge status={request.status} />
      </div>

      {/* What approval needs, in one line (booking flow, 2026-11-26). */}
      {request.payment_status !== "paid" && (
        <ul className="mb-6 flex flex-wrap gap-2 text-sm">
          <ReadyChip ok={Boolean(request.assigned_room_unit_id)} label="호실 배정" />
          {!isKo && (
            <ReadyChip
              ok={!needsVerification(request)}
              label={request.passport_checked_at ? "인증 확인" : passportActive ? "인증 사진 확인 필요" : "인증 대기"}
            />
          )}
          <ReadyChip ok label="남성 체크 (예약 폼)" />
        </ul>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Details */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">
              고객 정보
            </h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <dt className="text-xs font-bold text-gray-500 uppercase">
                  이름
                </dt>
                <dd className="text-base text-gray-900 mt-1">
                  {request.guest_name}
                </dd>
              </div>
              {request.locale === "ko" ? (
                <div>
                  <dt className="text-xs font-bold text-gray-500 uppercase">
                    휴대폰 · 한국어 사이트
                  </dt>
                  <dd className="text-base text-gray-900 mt-1">
                    <a
                      href={`tel:${request.guest_phone}`}
                      className="text-indigo-600 hover:text-indigo-700"
                    >
                      {request.guest_phone}
                    </a>
                    {request.stay_months ? (
                      <span className="ml-2 text-sm text-gray-500">
                        {request.stay_months}개월
                      </span>
                    ) : null}
                    <p className="mt-1 text-xs text-gray-500">
                      이메일이 없는 요청입니다. 카카오톡 채널이나 문자로 답장해 주세요.
                    </p>
                  </dd>
                </div>
              ) : (
                <div>
                  <dt className="text-xs font-bold text-gray-500 uppercase">
                    이메일
                  </dt>
                  <dd className="text-base text-gray-900 mt-1">
                    <a
                      href={`mailto:${request.guest_email}`}
                      className="text-indigo-600 hover:text-indigo-700"
                    >
                      {request.guest_email}
                    </a>
                  </dd>
                </div>
              )}
              {!request.whatsapp_number && request.locale !== "ko" && (
                <div>
                  <dt className="text-xs font-bold text-gray-500 uppercase">
                    WhatsApp
                  </dt>
                  <dd className="text-sm text-gray-700 mt-1">
                    WhatsApp 없음, 이메일로 연락
                  </dd>
                </div>
              )}
              {request.whatsapp_number && (
                <div>
                  <dt className="text-xs font-bold text-gray-500 uppercase">
                    WhatsApp
                  </dt>
                  <dd className="text-base text-gray-900 mt-1">
                    <a
                      href={`https://wa.me/${request.whatsapp_number.replace(/^\+/, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 hover:text-indigo-700"
                    >
                      {request.whatsapp_number}
                    </a>
                  </dd>
                  <dd className="text-sm mt-1">
                    {waChat ? (
                      <Link
                        href={`/admin/whatsapp/${waChat.id}`}
                        className="font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        WhatsApp 대화 보기 →
                      </Link>
                    ) : (
                      <span className="text-gray-500">아직 WhatsApp 대화 없음</span>
                    )}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-xs font-bold text-gray-500 uppercase">
                  인원
                </dt>
                <dd className="text-base text-gray-900 mt-1">
                  {request.guest_count}명
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-gray-500 uppercase">
                  접수일시
                </dt>
                <dd className="text-base text-gray-900 mt-1">
                  {new Date(request.created_at).toLocaleString("ko-KR")}
                </dd>
              </div>
            </dl>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 lg:flex-1">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">
              예약 상세
            </h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <dt className="text-xs font-bold text-gray-500 uppercase">
                  객실
                </dt>
                <dd className="text-base text-gray-900 mt-1">
                  {request.rooms?.name || request.room_slug}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-gray-500 uppercase">
                  숙박 기간
                </dt>
                <dd className="text-base text-gray-900 mt-1">
                  {stayDays}일
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-gray-500 uppercase">
                  체크인
                </dt>
                <dd className="text-base text-gray-900 mt-1">
                  {request.check_in_date}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-gray-500 uppercase">
                  체크아웃
                </dt>
                <dd className="text-base text-gray-900 mt-1">
                  {request.check_out_date}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-gray-500 uppercase">
                  침구 세트 (선결제)
                </dt>
                <dd className="text-base text-gray-900 mt-1">
                  {request.bedding_prepaid ? "포함 ($15)" : "미포함"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-bold text-gray-500 uppercase">
                  예상 총액
                </dt>
                {request.locale === "ko" ? (
                  <dd className="mt-1 text-gray-900">
                    <span className="text-2xl font-extrabold">
                      {request.estimated_total_krw != null
                        ? `₩${request.estimated_total_krw.toLocaleString("ko-KR")}`
                        : "가격 미입력"}
                    </span>
                    <span className="mt-1 block text-sm text-gray-500">
                      {request.monthly_rate_krw != null
                        ? `월 ₩${request.monthly_rate_krw.toLocaleString("ko-KR")} × ${request.stay_months ?? 1}개월`
                        : ""}
                      {request.deposit_krw != null
                        ? ` · 보증금 ₩${request.deposit_krw.toLocaleString("ko-KR")} 별도`
                        : ""}
                      {" · 매달 계좌이체 (PayPal 아님)"}
                    </span>
                  </dd>
                ) : (
                  <dd className="text-2xl font-extrabold text-gray-900 mt-1">
                    {formatUSD(request.estimated_total)}
                    <span className="ml-3 text-base font-normal text-gray-500">
                      {formatApproxKRW(request.estimated_total)}
                    </span>
                  </dd>
                )}
              </div>
              <div>
                <dt className="text-xs font-bold text-gray-500 uppercase">
                  결제 상태
                </dt>
                <dd className="text-base text-gray-900 mt-1">
                  {PAYMENT_STATUS_LABELS_KO[request.payment_status]}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-gray-500 uppercase">
                  결제 수단
                </dt>
                <dd className="text-base text-gray-900 mt-1">
                  {request.payment_provider || "—"}
                </dd>
              </div>
              {request.payment_order_id && (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-bold text-gray-500 uppercase">
                    PayPal 주문 ID
                  </dt>
                  <dd className="text-sm text-gray-900 mt-1 break-all">
                    {request.payment_order_id}
                  </dd>
                </div>
              )}
              {request.payment_capture_id && (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-bold text-gray-500 uppercase">
                    PayPal 결제 ID
                  </dt>
                  <dd className="text-sm text-gray-900 mt-1 break-all">
                    {request.payment_capture_id}
                  </dd>
                </div>
              )}
              {request.payment_paid_at && (
                <div>
                  <dt className="text-xs font-bold text-gray-500 uppercase">
                    결제 완료 시각
                  </dt>
                  <dd className="text-base text-gray-900 mt-1">
                    {new Date(request.payment_paid_at).toLocaleString("ko-KR")}
                  </dd>
                </div>
              )}
              {request.refund_amount > 0 && (
                <div>
                  <dt className="text-xs font-bold text-gray-500 uppercase">
                    환불 금액
                  </dt>
                  <dd className="text-base text-gray-900 mt-1">
                    {formatUSD(request.refund_amount)}
                    {request.refunded_at && (
                      <span className="ml-2 text-sm text-gray-500">
                        {new Date(request.refunded_at).toLocaleString("ko-KR")}
                      </span>
                    )}
                  </dd>
                </div>
              )}
              {request.payment_expires_at && request.payment_status !== "paid" && (
                <div>
                  <dt className="text-xs font-bold text-gray-500 uppercase">
                    결제 링크 만료
                  </dt>
                  <dd className="text-base text-gray-900 mt-1">
                    {new Date(request.payment_expires_at).toLocaleString("ko-KR")}
                  </dd>
                </div>
              )}
              {request.payment_error && (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-bold text-gray-500 uppercase">
                    결제 오류
                  </dt>
                  <dd className="text-sm text-red-700 mt-1">
                    {request.payment_error}
                  </dd>
                </div>
              )}
            </dl>

            {request.notes && (
              <div className="mt-4 pt-4 border-t border-gray-200">
                <dt className="text-xs font-bold text-gray-500 uppercase mb-1">
                  고객 메모
                </dt>
                <dd className="text-base text-gray-600 whitespace-pre-line">
                  {request.notes}
                </dd>
              </div>
            )}
          </div>

          <AutoEmailLog rows={autoEmails} />
          <EmailHistory sends={emailSends} receives={emailReceives} />
        </div>

        {/* Actions Sidebar */}
        <div className="space-y-6">
          {!isKo && (
            <div id="passport" className="scroll-mt-24">
              <PassportCard
                requestId={request.id}
                checkOutDate={request.check_out_date}
                hasPhoto={Boolean(passportActive)}
                uploadedAt={passportActive?.uploaded_at ?? null}
                checkedAt={request.passport_checked_at ?? null}
                deletedAt={!passportActive ? (passportLatest?.deleted_at ?? null) : null}
                linkCreatedAt={request.passport_token_created_at ?? null}
                hasWhatsApp={Boolean(waChat)}
                log={[...passportLog]}
              />
            </div>
          )}
          <RoomUnitAssignment
            request={request}
            units={roomUnitAvailability}
          />
          <div id="documents" className="scroll-mt-24">
            <DocumentsCard request={request} templates={documentTemplates} />
          </div>
          <RequestActions request={request} templates={templates} />
          {(request.payment_status === "paid" ||
            request.status === "confirmed") && (
            <ReviewInviteButton
              requestId={request.id}
              guestName={request.guest_name}
              guestEmail={request.guest_email}
              roomTypeName={request.rooms?.name ?? request.room_slug}
              checkInDate={request.check_in_date}
              checkOutDate={request.check_out_date}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ReadyChip({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li
      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 font-medium ${
        ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800"
      }`}
    >
      {ok ? "✓" : "○"} {label}
    </li>
  );
}
