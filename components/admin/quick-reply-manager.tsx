"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  BODY_MAX,
  LABEL_MAX,
  quickReplyProblems,
  renderQuickReply,
  SITE,
  VERIFICATION_LINK,
  type QuickReply,
} from "@/lib/whatsapp/quick-replies";

type Draft = { label: string; body: string; asks_men_only: boolean };
const EMPTY: Draft = { label: "", body: "", asks_men_only: false };

const btn =
  "rounded-lg border px-3 py-2 text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed";

async function call(url: string, method: string, body?: unknown): Promise<{ ok: boolean; problems?: string[] }> {
  const res = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.ok) return { ok: true };
  const json = (await res.json().catch(() => ({}))) as { problems?: string[] };
  return { ok: false, problems: json.problems ?? ["저장하지 못했습니다. 다시 시도해 주세요."] };
}

/** Add, edit, reorder and delete the manager's quick replies. */
export function QuickReplyManager({ replies }: { replies: QuickReply[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(fn: () => Promise<{ ok: boolean; problems?: string[] }>) {
    setBusy(true);
    setError("");
    const r = await fn();
    setBusy(false);
    if (!r.ok) setError((r.problems ?? []).join(" "));
    router.refresh();
    return r.ok;
  }

  return (
    <div className="space-y-3">
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <ul className="space-y-3">
        {replies.map((q, i) =>
          editing === q.id ? (
            <li key={q.id}>
              <ReplyForm
                initial={q}
                busy={busy}
                onCancel={() => setEditing(null)}
                onSave={async (d) => {
                  if (await run(() => call(`/api/admin/whatsapp/quick-replies/${q.id}`, "PATCH", d))) setEditing(null);
                }}
              />
            </li>
          ) : (
            <li key={q.id} className="bg-white rounded-2xl shadow-sm border border-gray-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-indigo-300 px-3 py-1 text-sm font-medium text-indigo-700">{q.label}</span>
                {q.body.includes(VERIFICATION_LINK) && <span className="text-xs text-gray-500">인증 링크 포함</span>}
                {q.asks_men_only && <span className="text-xs text-gray-500">남성 확인 질문</span>}
              </div>
              <p className="whitespace-pre-wrap text-sm text-gray-800">{renderQuickReply(q.body)}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => setEditing(q.id)} className={`${btn} border-gray-300 text-gray-700 hover:bg-gray-50`}>
                  수정
                </button>
                <button
                  type="button"
                  disabled={busy || i === 0}
                  onClick={() => run(() => call(`/api/admin/whatsapp/quick-replies/${q.id}`, "PATCH", { move: "up" }))}
                  className={`${btn} border-gray-300 text-gray-700 hover:bg-gray-50`}
                  aria-label="위로"
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={busy || i === replies.length - 1}
                  onClick={() => run(() => call(`/api/admin/whatsapp/quick-replies/${q.id}`, "PATCH", { move: "down" }))}
                  className={`${btn} border-gray-300 text-gray-700 hover:bg-gray-50`}
                  aria-label="아래로"
                >
                  ↓
                </button>
                {deleting === q.id ? (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        await run(() => call(`/api/admin/whatsapp/quick-replies/${q.id}`, "DELETE"));
                        setDeleting(null);
                      }}
                      className={`${btn} border-red-300 bg-red-600 text-white hover:bg-red-700`}
                    >
                      정말 삭제
                    </button>
                    <button type="button" disabled={busy} onClick={() => setDeleting(null)} className={`${btn} border-gray-300 text-gray-700`}>
                      취소
                    </button>
                  </>
                ) : (
                  <button type="button" disabled={busy} onClick={() => setDeleting(q.id)} className={`${btn} border-red-200 text-red-700 hover:bg-red-50`}>
                    삭제
                  </button>
                )}
              </div>
            </li>
          ),
        )}
      </ul>

      {editing === "new" ? (
        <ReplyForm
          initial={EMPTY}
          busy={busy}
          onCancel={() => setEditing(null)}
          onSave={async (d) => {
            if (await run(() => call("/api/admin/whatsapp/quick-replies", "POST", d))) setEditing(null);
          }}
        />
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => setEditing("new")}
          className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-base font-semibold text-white hover:bg-indigo-700"
        >
          빠른 답장 추가
        </button>
      )}
    </div>
  );
}

function ReplyForm({
  initial,
  busy,
  onSave,
  onCancel,
}: {
  initial: Draft;
  busy: boolean;
  onSave: (d: Draft) => void;
  onCancel: () => void;
}) {
  const [d, setD] = useState<Draft>({ label: initial.label, body: initial.body, asks_men_only: initial.asks_men_only });
  const problems = d.label || d.body ? quickReplyProblems(d) : [];
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-indigo-300 p-4 space-y-3">
      <label className="block">
        <span className="text-sm font-medium text-gray-700">버튼 이름 (한국어)</span>
        <input
          value={d.label}
          maxLength={LABEL_MAX}
          onChange={(e) => setD({ ...d, label: e.target.value })}
          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-base"
          placeholder="예: 체크인 안내"
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-gray-700">손님에게 보낼 문구 (영어)</span>
        <textarea
          value={d.body}
          maxLength={BODY_MAX}
          rows={6}
          onChange={(e) => setD({ ...d, body: e.target.value })}
          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-base"
        />
      </label>
      <p className="text-xs text-gray-500">
        <code className="rounded bg-gray-100 px-1">{VERIFICATION_LINK}</code>: 보낼 때 그 예약의 인증 링크로 바뀝니다.{" "}
        <code className="rounded bg-gray-100 px-1">{SITE}</code>: 웹사이트 주소. 여권·신분증 같은 단어는 WhatsApp 정책상 쓸 수 없습니다.
      </p>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={d.asks_men_only} onChange={(e) => setD({ ...d, asks_men_only: e.target.checked })} className="h-4 w-4" />
        이 문구를 보내면 남성 확인 질문을 한 것으로 기록
      </label>
      {problems.length > 0 && (
        <ul className="list-disc pl-5 text-sm text-red-700">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy || problems.length > 0 || !d.label.trim() || !d.body.trim()}
          onClick={() => onSave(d)}
          className="flex-1 rounded-lg bg-indigo-600 px-4 py-3 text-base font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {busy ? "저장 중…" : "저장"}
        </button>
        <button type="button" disabled={busy} onClick={onCancel} className="rounded-lg border border-gray-300 px-4 py-3 text-base font-medium text-gray-700">
          취소
        </button>
      </div>
    </div>
  );
}
