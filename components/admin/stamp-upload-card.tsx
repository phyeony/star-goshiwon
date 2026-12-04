"use client";

import { useState } from "react";

const ERRORS: Record<string, string> = {
  not_png: "PNG 파일만 올릴 수 있어요 (배경이 투명한 PNG 권장).",
  too_large: "2MB 이하 파일만 올릴 수 있어요.",
  missing_file: "파일을 선택해 주세요.",
};

/**
 * Upload / replace the 직인 image. It is stored privately and only ever read
 * through admin-only routes, so it never sits in the public repo.
 */
export function StampUploadCard() {
  const [version, setVersion] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setMessage(null);
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await fetch("/api/admin/documents/stamp", {
        method: "POST",
        body: form,
      });
      if (!res.ok) {
        const { error } = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setMessage(ERRORS[error ?? ""] ?? "업로드에 실패했어요.");
        return;
      }
      setMessage("직인을 저장했어요.");
      setVersion(Date.now());
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-8 max-w-3xl rounded-xl border border-gray-200 bg-white px-4 py-3 flex flex-wrap items-center gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element -- private, no-store route */}
      <img
        src={`/api/admin/documents/stamp?v=${version}`}
        alt="직인"
        className="h-16 w-16 rounded border border-dashed border-gray-300 object-contain"
      />
      <div className="flex-1 min-w-[12rem]">
        <p className="text-sm font-medium text-gray-900">직인 이미지</p>
        <p className="text-sm text-gray-600 mt-0.5">
          비공개 저장소에만 보관되고, 관리자 화면과 발급 문서에만 찍혀요.
          배경이 투명한 PNG를 올려 주세요.
        </p>
        {message && <p className="text-sm text-indigo-700 mt-1">{message}</p>}
      </div>
      <label className="px-4 py-2 rounded-lg text-sm font-medium text-gray-700 border border-gray-300 hover:bg-gray-50 cursor-pointer">
        {busy ? "올리는 중…" : "직인 올리기"}
        <input
          type="file"
          accept="image/png"
          className="hidden"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void upload(file);
          }}
        />
      </label>
    </div>
  );
}
