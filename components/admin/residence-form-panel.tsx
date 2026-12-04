"use client";

import { useEffect, useState } from "react";
import type { BookingRequestWithRoom } from "@/lib/types";

type Lang = "en" | "zh";

const ERROR_TEXT: Record<string, string> = {
  no_email: "이 예약에는 이메일 주소가 없어요. PDF를 받아서 직접 전달해 주세요.",
  send_failed: "이메일 발송에 실패했어요.",
  invalid_body: "입력값을 확인해 주세요.",
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * HiKorea's 거주/숙소제공 확인서 for this booking. The admin types the
 * guest's part here; the PDF is built on the server for each preview,
 * download or send and never stored. Typed values stay in this component
 * (not even sessionStorage) because they include the ARC number.
 */
export function ResidenceFormPanel({
  request,
  editorPrefix,
}: {
  request: BookingRequestWithRoom;
  /** Rendered above the form (the document-type switch). */
  editorPrefix: React.ReactNode;
}) {
  const [lang, setLang] = useState<Lang>("en");
  const [guest, setGuest] = useState({
    name: request.guest_name,
    nationality: "",
    alienRegistrationNumber: "",
    phone: request.whatsapp_number ?? request.guest_phone ?? "",
    room: request.room_units?.name ?? "",
    issueDate: todayIso(),
  });
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function post(send: boolean): Promise<Response> {
    return fetch(`/api/admin/requests/${request.id}/residence-form`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang, send, guest }),
    });
  }

  async function readError(res: Response): Promise<string> {
    const body = (await res.json().catch(() => ({}))) as {
      error?: string;
      fields?: string[];
    };
    if (body.error === "unprintable") {
      return `${(body.fields ?? []).join(", ")}: 영문, 숫자로 입력해 주세요 (여권과 같은 표기).`;
    }
    return ERROR_TEXT[body.error ?? ""] ?? `오류 (HTTP ${res.status})`;
  }

  // Rebuild the preview shortly after typing stops.
  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    const timer = window.setTimeout(async () => {
      const res = await post(false);
      if (cancelled) return;
      if (!res.ok) {
        setError(await readError(res));
        return;
      }
      setError(null);
      url = URL.createObjectURL(await res.blob());
      if (!cancelled) setPdfUrl(url);
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, guest]);

  function download() {
    if (!pdfUrl) return;
    const a = document.createElement("a");
    a.href = pdfUrl;
    a.download = `거주숙소제공확인서_${lang === "en" ? "영문병기" : "중문병기"}_${guest.name || "guest"}.pdf`;
    a.click();
  }

  async function sendToGuest() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await post(true);
      if (!res.ok) {
        setError(await readError(res));
        return;
      }
      setNotice(`${request.guest_email}로 PDF를 첨부해 보냈어요.`);
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    "block w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500";
  const labelClass = "block text-xs font-bold text-gray-700 uppercase mb-1";
  const toggleBase = "px-3 py-1.5 text-sm font-medium transition-colors";
  const field = (
    key: keyof typeof guest,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {}
  ) => (
    <div>
      <label htmlFor={`res-${key}`} className={labelClass}>
        {label}
      </label>
      <input
        id={`res-${key}`}
        value={guest[key]}
        onChange={(e) => {
          setGuest((prev) => ({ ...prev, [key]: e.target.value }));
          setNotice(null);
        }}
        className={inputClass}
        {...props}
      />
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="space-y-4">
        {editorPrefix}

        <div className="inline-flex rounded-lg border border-gray-300 overflow-hidden">
          {(
            [
              ["en", "영문병기"],
              ["zh", "중문병기"],
            ] as const
          ).map(([value, label], i) => (
            <button
              key={value}
              type="button"
              onClick={() => setLang(value)}
              className={`${toggleBase} ${i > 0 ? "border-l border-gray-300" : ""} ${lang === value ? "bg-indigo-600 text-white" : "bg-white text-gray-700 hover:bg-gray-50"}`}
            >
              {label}
            </button>
          ))}
        </div>

        <p className="text-xs text-gray-600 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
          하이코리아 공식 양식에 우리 정보와 직인이 들어가 있어요. 손님 정보는
          <strong> 영문·숫자</strong>로 입력하세요. 입력한 내용은 저장되지
          않아요. 출입국 제출 시 사업자등록증 사본과 숙박료 영수증도 함께
          안내해 주세요.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {field("name", "성명 (여권 표기)")}
          {field("nationality", "국적 (영문)", { placeholder: "United States" })}
          {field("alienRegistrationNumber", "외국인등록번호 (있는 경우만)", {
            placeholder: "000000-0000000",
          })}
          {field("phone", "연락처")}
          {field("room", "호실")}
          {field("issueDate", "작성일", { type: "date" })}
        </div>
        <p className="text-xs text-gray-500">
          거주/숙소 제공일은 입실일({request.check_in_date})로 들어가요.
        </p>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
            {notice}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={download}
            disabled={!pdfUrl || !!error}
            className="flex-1 px-4 py-2 rounded-lg text-sm font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50"
          >
            PDF 받기 / 인쇄
          </button>
          <button
            type="button"
            onClick={sendToGuest}
            disabled={busy || !!error || !request.guest_email}
            className="flex-1 px-4 py-2 rounded-lg text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
          >
            {busy ? "발송 중..." : "게스트에게 발송 (PDF 첨부)"}
          </button>
        </div>
      </div>

      <div className="flex flex-col lg:h-full">
        <div className="text-xs font-bold text-gray-700 uppercase mb-1">
          미리보기
        </div>
        <div className="border border-gray-200 rounded-lg bg-gray-50 lg:flex-1 h-[60vh] overflow-hidden">
          {pdfUrl ? (
            <iframe
              src={pdfUrl}
              title="거주/숙소제공 확인서 미리보기"
              className="h-full w-full"
            />
          ) : (
            <div className="h-full flex items-center justify-center text-sm text-gray-500">
              불러오는 중…
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
