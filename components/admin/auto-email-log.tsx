import Link from "next/link";
import { EMAIL_KIND_LABELS, type EmailLogRow } from "@/lib/email-log";

function fmt(iso: string) {
  return new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" });
}

function StatusChip({ status }: { status: EmailLogRow["status"] }) {
  if (status === "sent") {
    return <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">전송됨</span>;
  }
  return (
    <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">
      {status === "not_configured" ? "설정 없음" : "실패"}
    </span>
  );
}

/** Automatic emails for one request (confirmation, payment link, …) and whether each went out. */
export function AutoEmailLog({ rows }: { rows: EmailLogRow[] }) {
  if (rows.length === 0) return null;
  const failed = rows.filter((r) => r.status !== "sent").length;
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-gray-900">자동 이메일</h2>
        {failed > 0 && <span className="text-sm font-semibold text-red-700">실패 {failed}건</span>}
      </div>
      <ul className="mt-3 divide-y divide-gray-100">
        {rows.map((r) => (
          <li key={r.id} className="py-2 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-gray-900">{EMAIL_KIND_LABELS[r.kind] ?? r.kind}</span>
              <StatusChip status={r.status} />
            </div>
            <p className="text-xs text-gray-500">
              {fmt(r.created_at)} · {r.recipient}
            </p>
            {r.error && <p className="mt-1 text-xs text-red-700 break-words">{r.error}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Banner for the requests list: emails that didn't go out this week. */
export function EmailFailureBanner({ rows }: { rows: EmailLogRow[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <p className="font-semibold">최근 7일 동안 보내지 못한 이메일이 {rows.length}건 있어요.</p>
      <ul className="mt-2 space-y-1">
        {rows.slice(0, 5).map((r) => (
          <li key={r.id}>
            {fmt(r.created_at)} · {EMAIL_KIND_LABELS[r.kind] ?? r.kind}
            {r.booking_request_id && (
              <>
                {" · "}
                <Link href={`/admin/requests/${r.booking_request_id}`} className="underline">
                  요청 보기
                </Link>
              </>
            )}
            {r.error && <span className="block text-xs text-red-700 break-words">{r.error}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
