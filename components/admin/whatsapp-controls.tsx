"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { copyText } from "@/lib/copy-text";
import { CATEGORY_LABEL, SWITCHABLE } from "@/lib/whatsapp/admin-labels";
import type { Category, Mode } from "@/lib/whatsapp-agent/types";

async function patch(url: string, body: unknown): Promise<boolean> {
  const res = await fetch(url, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.ok;
}

const btn =
  "rounded-lg border px-3 py-1.5 text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed";

/** Agent on/off for all chats, and the per-topic auto-answer switches. */
export function WhatsAppSettingsForm({
  mode,
  autoSend,
  stats,
}: {
  mode: Mode;
  autoSend: Record<Category, boolean>;
  stats: Record<string, { good: number; bad: number }>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const live = mode === "live";

  async function save(body: unknown) {
    setBusy(true);
    setError("");
    const ok = await patch("/api/admin/whatsapp/settings", body);
    setBusy(false);
    if (!ok) setError("저장하지 못했습니다. 다시 시도해 주세요.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900">AI 자동 답변</h2>
          <p className="text-sm text-gray-600 mt-1">
            {live
              ? "켜짐: 아래에서 켠 주제는 AI가 바로 답하고, 나머지는 매니저에게 넘깁니다."
              : "꺼짐: AI가 아무것도 보내지 않습니다. 모든 메시지는 WhatsApp 앱에서 직접 답해 주세요."}
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (live || confirm("AI 자동 답변을 켤까요? 손님에게 실제로 메시지가 나갑니다.")) {
              save({ mode: live ? "off" : "live" });
            }
          }}
          className={`${btn} ${live ? "border-gray-300 text-gray-700 hover:bg-gray-50" : "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"}`}
        >
          {live ? "끄기" : "켜기"}
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5">
        <h2 className="text-lg font-bold text-gray-900">주제별 자동 답변</h2>
        <p className="text-sm text-gray-600 mt-1">
          끈 주제는 항상 매니저에게 넘깁니다. 할인, 예약 상태, 불편 사항 같은 주제는 항상 매니저 몫이라 여기 없습니다.
        </p>
        <ul className="mt-4 divide-y divide-gray-100">
          {SWITCHABLE.map((c) => {
            const s = stats[c];
            return (
              <li key={c} className="flex items-center justify-between gap-4 py-2.5">
                <div>
                  <span className="text-sm font-medium text-gray-900">{CATEGORY_LABEL[c]}</span>
                  {s && (
                    <span className="ml-2 text-xs text-gray-500">
                      평가 ✓ {s.good} · ✗ {s.bad}
                    </span>
                  )}
                </div>
                <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={autoSend[c]}
                    disabled={busy}
                    onChange={(e) => save({ autoSend: { [c]: e.target.checked } })}
                  />
                  {autoSend[c] ? "자동" : "매니저"}
                </label>
              </li>
            );
          })}
        </ul>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

/** Per-chat switch: the agent answers here, or leaves this chat alone. */
export function BotStateControl({
  conversationId,
  botState,
  pausedUntil,
}: {
  conversationId: string;
  botState: "active" | "paused_by_manager" | "off";
  pausedUntil: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const paused = botState === "paused_by_manager" && pausedUntil && Date.parse(pausedUntil) > Date.now();

  async function set(state: "active" | "off") {
    setBusy(true);
    await patch(`/api/admin/whatsapp/conversations/${conversationId}`, { botState: state });
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <p className="text-sm text-gray-700">
        {botState === "off"
          ? "이 채팅은 AI가 답하지 않습니다."
          : paused
            ? `매니저 답장으로 일시정지 중 (${new Date(pausedUntil!).toLocaleString("ko-KR")}까지). 초안만 만듭니다.`
            : "AI가 이 채팅에 답합니다."}
      </p>
      <div className="flex flex-wrap gap-2">
        {(botState === "off" || paused) && (
          <button
            type="button"
            disabled={busy}
            onClick={() => set("active")}
            className={`${btn} border-emerald-600 text-emerald-700 hover:bg-emerald-50`}
          >
            {paused ? "일시정지 해제" : "AI 다시 켜기"}
          </button>
        )}
        {botState !== "off" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => set("off")}
            className={`${btn} border-gray-300 text-gray-700 hover:bg-gray-50`}
          >
            이 채팅 AI 끄기
          </button>
        )}
      </div>
    </div>
  );
}

/** Copy the AI's draft, rate the turn ✓ / ✗, and leave a note on it. */
export function RunActions({
  runId,
  draft,
  rating,
  note,
  betterReply,
}: {
  runId: string;
  draft: string;
  rating: "good" | "bad" | null;
  note: string | null;
  betterReply: string | null;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [noteText, setNoteText] = useState(note ?? "");
  const [betterText, setBetterText] = useState(betterReply ?? "");
  const [error, setError] = useState("");
  const hasNote = Boolean(note || betterReply);

  async function rate(value: "good" | "bad") {
    setBusy(true);
    const next = rating === value ? null : value;
    await patch(`/api/admin/whatsapp/runs/${runId}`, { rating: next });
    setBusy(false);
    // A ✗ without a note opens the note box: the why is what improves the agent.
    if (next === "bad" && !hasNote) setEditing(true);
    router.refresh();
  }

  async function saveNote() {
    setBusy(true);
    setError("");
    const ok = await patch(`/api/admin/whatsapp/runs/${runId}`, { note: noteText, betterReply: betterText });
    setBusy(false);
    if (!ok) {
      setError("저장하지 못했습니다. 다시 시도해 주세요.");
      return;
    }
    setEditing(false);
    router.refresh();
  }

  const field =
    "mt-1 block w-full rounded-lg border border-gray-300 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500";

  return (
    <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      {draft && (
        <button
          type="button"
          onClick={async () => {
            if (await copyText(draft)) {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }
          }}
          className={`${btn} border-indigo-300 text-indigo-700 hover:bg-indigo-50`}
        >
          {copied ? "복사됨" : "초안 복사"}
        </button>
      )}
      <span className="text-xs text-gray-500 ml-1">이대로 보내도 될 답변인가요?</span>
      <button
        type="button"
        disabled={busy}
        onClick={() => rate("good")}
        aria-pressed={rating === "good"}
        className={`${btn} ${rating === "good" ? "border-emerald-600 bg-emerald-600 text-white" : "border-gray-300 text-gray-700 hover:bg-gray-50"}`}
      >
        ✓ 좋음
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => rate("bad")}
        aria-pressed={rating === "bad"}
        className={`${btn} ${rating === "bad" ? "border-red-600 bg-red-600 text-white" : "border-gray-300 text-gray-700 hover:bg-gray-50"}`}
      >
        ✗ 별로
      </button>
      {!editing && (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className={`${btn} border-gray-300 text-gray-700 hover:bg-gray-50`}
        >
          {hasNote ? "메모 수정" : "메모 남기기"}
        </button>
      )}
    </div>
    {!editing && hasNote && (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-gray-900">
        {note && (
          <p className="whitespace-pre-wrap">
            <span className="text-xs font-medium text-gray-500">메모 </span>
            {note}
          </p>
        )}
        {betterReply && (
          <p className="mt-1 whitespace-pre-wrap">
            <span className="text-xs font-medium text-gray-500">이렇게 답했어야 함 </span>
            {betterReply}
          </p>
        )}
      </div>
    )}
    {editing && (
      <div className="rounded-lg border border-gray-200 bg-white p-3">
        <label className="block text-xs font-medium text-gray-600">
          무엇이 문제였나요?
          <textarea
            rows={2}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="예: 너무 길어요 / 보증금 설명이 빠졌어요 / 매니저에게 넘겼어야 해요"
            className={field}
          />
        </label>
        <label className="mt-2 block text-xs font-medium text-gray-600">
          이렇게 답했어야 함 (선택, 영어로)
          <textarea
            rows={3}
            value={betterText}
            onChange={(e) => setBetterText(e.target.value)}
            className={field}
          />
        </label>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={saveNote}
            className={`${btn} border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700`}
          >
            저장
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setNoteText(note ?? "");
              setBetterText(betterReply ?? "");
              setEditing(false);
            }}
            className={`${btn} border-gray-300 text-gray-700 hover:bg-gray-50`}
          >
            취소
          </button>
        </div>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </div>
    )}
    </div>
  );
}

/** One-tap canned messages (lib/whatsapp/quick-replies.ts). */
export interface QuickReplyOption {
  id: string;
  label: string;
  /** The text as the guest gets it, with "[verification link]" for the link. */
  preview: string;
  needsBooking: boolean;
}

/**
 * The manager's quick replies. Tap one to see the exact text, then 보내기.
 * No browser dialog, so it works the same on a phone.
 */
export function QuickReplies({
  conversationId,
  replies,
  windowOpen,
  hasBooking,
  onSent,
}: {
  conversationId: string;
  replies: QuickReplyOption[];
  windowOpen: boolean;
  hasBooking: boolean;
  onSent?: () => void;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const chosen = replies.find((r) => r.id === selected) ?? null;

  async function send(r: QuickReplyOption) {
    setBusy(true);
    setMessage(null);
    const res = await fetch(`/api/admin/whatsapp/conversations/${conversationId}/quick-reply`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: r.id }),
    });
    setBusy(false);
    if (res.ok) {
      setSelected(null);
      setMessage({ ok: true, text: `"${r.label}" 보냈습니다.` });
      router.refresh();
      onSent?.();
      return;
    }
    const json = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
    setMessage({
      ok: false,
      text:
        json.error === "window_closed"
          ? "손님의 마지막 메시지가 24시간이 지나 보낼 수 없습니다."
          : json.error === "no_booking"
            ? "연결된 예약 요청이 없어 링크를 만들 수 없습니다."
            : `전송 실패${json.detail ? `: ${json.detail}` : ""}`,
    });
  }

  return (
    <div className="space-y-3">
      {!windowOpen && (
        <p className="text-sm text-gray-500">
          손님의 마지막 메시지 후 24시간이 지나 보낼 수 없습니다 (WhatsApp 규칙). 손님이 다시 메시지하면 쓸 수 있습니다.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {replies.map((r) => {
          const blocked = !windowOpen || (r.needsBooking && !hasBooking);
          const active = selected === r.id;
          return (
            <button
              key={r.id}
              type="button"
              disabled={blocked || busy}
              onClick={() => {
                setMessage(null);
                setSelected(active ? null : r.id);
              }}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition disabled:opacity-40 disabled:cursor-not-allowed ${
                active ? "border-indigo-600 bg-indigo-600 text-white" : "border-indigo-300 bg-white text-indigo-700 hover:bg-indigo-50"
              }`}
            >
              {r.label}
            </button>
          );
        })}
        {replies.length === 0 && <p className="text-sm text-gray-500">빠른 답장이 없습니다.</p>}
      </div>
      {chosen && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 space-y-3">
          <p className="whitespace-pre-wrap text-sm text-gray-900">{chosen.preview}</p>
          {chosen.needsBooking && (
            <p className="text-xs text-gray-500">보낼 때 새 인증 링크를 만듭니다 (이전 링크는 더 이상 열리지 않음).</p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => send(chosen)}
              className="flex-1 rounded-lg bg-indigo-600 px-4 py-3 text-base font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {busy ? "보내는 중…" : "손님에게 보내기"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setSelected(null)}
              className="rounded-lg border border-gray-300 bg-white px-4 py-3 text-base font-medium text-gray-700 hover:bg-gray-50"
            >
              취소
            </button>
          </div>
        </div>
      )}
      {message && <p className={`text-sm ${message.ok ? "text-emerald-700" : "text-red-600"}`}>{message.text}</p>}
    </div>
  );
}

/**
 * Phones: a bar fixed to the bottom of the chat page that opens the quick
 * replies as a sheet, so the manager doesn't scroll past the whole chat.
 */
export function QuickReplyBar(props: {
  conversationId: string;
  replies: QuickReplyOption[];
  windowOpen: boolean;
  hasBooking: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="xl:hidden">
      {open && <button type="button" aria-label="닫기" onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-black/30" />}
      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-gray-200 bg-white shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
        {open ? (
          <div className="max-h-[70vh] overflow-y-auto p-4 pb-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-gray-900">빠른 답장</h2>
              <div className="flex items-center gap-3">
                <a href="/admin/whatsapp/quick-replies" className="text-sm font-medium text-indigo-700">편집</a>
                <button type="button" onClick={() => setOpen(false)} className="text-sm font-medium text-gray-600">
                  닫기
                </button>
              </div>
            </div>
            <QuickReplies {...props} onSent={() => setOpen(false)} />
          </div>
        ) : (
          <div className="p-3">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-base font-semibold text-white"
            >
              빠른 답장 보내기
            </button>
            {!props.windowOpen && <p className="mt-1 text-center text-xs text-gray-500">24시간이 지나 지금은 보낼 수 없습니다.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

/** 다시 보내기 on a reply that failed to send. */
export function ResendButton({ runId, text }: { runId: string; text: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function resend() {
    if (!confirm(`이 답변을 손님에게 다시 보낼까요?\n\n${text}`)) return;
    setBusy(true);
    setError("");
    const res = await fetch(`/api/admin/whatsapp/runs/${runId}/resend`, { method: "POST" });
    setBusy(false);
    if (res.ok) {
      router.refresh();
      return;
    }
    const json = (await res.json().catch(() => ({}))) as { status?: string; detail?: string };
    setError(
      json.status === "window_closed"
        ? "손님의 마지막 메시지가 24시간이 지나 보낼 수 없습니다."
        : json.status === "busy"
          ? "AI가 이 채팅을 처리 중입니다. 잠시 후 다시 눌러 주세요."
          : `전송 실패${json.detail ? `: ${json.detail}` : ""}`,
    );
  }

  return (
    <div className="space-y-1">
      <button
        type="button"
        disabled={busy}
        onClick={resend}
        className={`${btn} border-red-300 text-red-700 hover:bg-red-50`}
      >
        {busy ? "보내는 중…" : "다시 보내기"}
      </button>
      {error && <p className="text-sm text-red-600 break-all">{error}</p>}
    </div>
  );
}

// How long the chat page keeps refreshing after a test message: the queue
// waits 15 s, then the model takes a few seconds.
const SIM_POLL_MS = 4_000;
const SIM_POLL_FOR_MS = 60_000;

/**
 * Types a guest message into a test chat (staging only). Without
 * conversationId it starts a new test chat under the given name.
 */
export function SimulatorComposer({ conversationId }: { conversationId?: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState("");
  const [as, setAs] = useState<"guest" | "manager">("guest");
  const [note, setNote] = useState("");

  function pollForReply() {
    setWaiting(true);
    const started = Date.now();
    const timer = setInterval(() => {
      router.refresh();
      if (Date.now() - started > SIM_POLL_FOR_MS) {
        clearInterval(timer);
        setWaiting(false);
      }
    }, SIM_POLL_MS);
  }

  async function send() {
    if (!text.trim()) return;
    setBusy(true);
    setError("");
    setNote("");
    const res = await fetch("/api/admin/whatsapp/simulate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(conversationId ? { conversationId, text, as } : { name: name || undefined, text }),
    });
    setBusy(false);
    const json = (await res.json().catch(() => ({}))) as { conversationId?: string; error?: string };
    if (!res.ok || !json.conversationId) {
      setError(`보내지 못했습니다${json.error ? ` (${json.error})` : ""}`);
      return;
    }
    setText("");
    if (!conversationId) {
      router.push(`/admin/whatsapp/${json.conversationId}`);
      return;
    }
    router.refresh();
    if (as === "manager") {
      setNote("매니저 답장처럼 AI가 12시간 일시정지됐습니다. 오른쪽 'AI 답변'에서 일시정지 해제하면 다음 손님 메시지에 AI가 답합니다.");
      return;
    }
    pollForReply();
  }

  return (
    <div className="space-y-2">
      {conversationId && (
        <div className="flex gap-2 text-sm">
          {(["guest", "manager"] as const).map((who) => (
            <button
              key={who}
              type="button"
              onClick={() => setAs(who)}
              className={`${btn} ${as === who ? "border-indigo-600 bg-indigo-50 text-indigo-800" : "border-gray-300 text-gray-600 hover:bg-gray-50"}`}
            >
              {who === "guest" ? "손님으로" : "매니저로 (WhatsApp 앱에서 직접 답장)"}
            </button>
          ))}
        </div>
      )}
      {!conversationId && (
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="손님 이름 (예: Test 1). 같은 이름이면 같은 채팅에 이어집니다"
          maxLength={40}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={as === "guest" ? "손님이 보낼 메시지를 영어로 입력하세요" : "매니저가 손님에게 보낼 답장"}
        rows={3}
        maxLength={2000}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
      />
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={busy || !text.trim()}
          onClick={send}
          className={`${btn} border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700`}
        >
          {busy ? "보내는 중…" : as === "guest" ? "손님으로 보내기" : "매니저로 보내기"}
        </button>
        {waiting && <span className="text-sm text-gray-500">AI 답변 기다리는 중 (약 20초)…</span>}
      </div>
      {note && <p className="text-sm text-gray-600">{note}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

/**
 * Links a test chat to a booking request (staging only), as the booking
 * form's WhatsApp number does for a real guest. Approving the request in
 * /admin/requests then makes the chat a confirmed guest for the AI.
 */
export function TestBookingLink({
  conversationId,
  linkedId,
  options,
}: {
  conversationId: string;
  linkedId: string | null;
  options: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function link(bookingRequestId: string | null) {
    setBusy(true);
    setError("");
    const res = await fetch("/api/admin/whatsapp/simulate/link", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ conversationId, bookingRequestId }),
    });
    setBusy(false);
    if (!res.ok) setError("연결하지 못했습니다");
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <select
        value={linkedId ?? ""}
        disabled={busy}
        onChange={(e) => link(e.target.value || null)}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
      >
        <option value="">연결 안 함</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

/**
 * Staging only: wipes this chat so the next message from the number is
 * handled as a brand-new guest. Two taps, so it can't happen by accident.
 */
export function ResetChatButton({ conversationId, openRequests }: { conversationId: string; openRequests: number }) {
  const router = useRouter();
  const [armed, setArmed] = useState<"chat" | "all" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function reset(closeRequests: boolean) {
    setBusy(true);
    setError("");
    const res = await fetch("/api/admin/whatsapp/reset", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ conversationId, closeRequests }),
    });
    setBusy(false);
    if (!res.ok) {
      setError("초기화하지 못했습니다. 다시 시도해 주세요.");
      setArmed(null);
      return;
    }
    router.push("/admin/whatsapp");
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <p className="text-sm text-gray-600">
        대화 기록과 AI 실행 기록을 지웁니다. 다음 메시지부터 AI가 처음 연락한 손님으로 대합니다.
      </p>
      <p className="text-sm text-gray-600">
        이 번호의 열린 예약 요청 {openRequests}개는 &quot;대화만&quot;이면 그대로 남아 AI가 계속 봅니다. &quot;요청도 정리&quot;하면
        닫힘(closed)으로 바뀌어 예약 요청이 없는 손님으로 테스트할 수 있습니다. 요청은 지워지지 않습니다.
      </p>
      {armed ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => reset(armed === "all")}
            className={`${btn} border-red-300 bg-red-600 text-white hover:bg-red-700`}
          >
            {busy ? "초기화 중…" : armed === "all" ? "정말 초기화 (요청도 정리)" : "정말 초기화 (대화만)"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setArmed(null)}
            className={`${btn} border-gray-300 bg-white text-gray-700 hover:bg-gray-50`}
          >
            취소
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setArmed("chat")}
            className={`${btn} border-red-300 bg-white text-red-700 hover:bg-red-50`}
          >
            대화만 초기화
          </button>
          <button
            type="button"
            disabled={openRequests === 0}
            onClick={() => setArmed("all")}
            className={`${btn} border-red-300 bg-white text-red-700 hover:bg-red-50`}
          >
            대화 + 예약 요청 정리
          </button>
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

/** Staging only: (re)creates the sample chats and lets the agent answer them. */
export function SampleChatsButton({ count }: { count: number }) {
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function create() {
    setBusy(true);
    setMessage("");
    const res = await fetch("/api/admin/whatsapp/simulate/samples", { method: "POST" });
    setBusy(false);
    setArmed(false);
    if (!res.ok) {
      setMessage("만들지 못했습니다. 다시 시도해 주세요.");
      return;
    }
    const { round } = (await res.json().catch(() => ({}))) as { round?: number };
    setMessage(`${round ?? "새"}회차를 만들었습니다. AI 답변은 1~2분 안에 차례로 들어옵니다. 잠시 후 새로고침해 주세요.`);
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <p className="text-sm text-gray-600">
        평가용 시나리오 {count}개를 테스트 대화로 만들고 AI가 답하게 합니다. 각 대화에서 ✓/✗와 메모를 남겨 주세요.
        누를 때마다 새 회차로 만들어지고, 이전 회차와 평가·메모는 그대로 남습니다.
      </p>
      {armed ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={create}
            className={`${btn} border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700`}
          >
            {busy ? "만드는 중…" : "정말 만들기"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setArmed(false)}
            className={`${btn} border-gray-300 bg-white text-gray-700 hover:bg-gray-50`}
          >
            취소
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setArmed(true)}
          className={`${btn} border-indigo-300 bg-white text-indigo-700 hover:bg-indigo-50`}
        >
          샘플 대화 만들기
        </button>
      )}
      {message && <p className="text-sm text-gray-700">{message}</p>}
    </div>
  );
}
