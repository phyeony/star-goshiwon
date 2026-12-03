import Link from "next/link";
import { QuickReplyManager } from "@/components/admin/quick-reply-manager";
import { listQuickReplies } from "@/lib/whatsapp/quick-reply-store";

export const dynamic = "force-dynamic";

export default async function QuickRepliesPage() {
  const { replies, editable } = await listQuickReplies();
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/admin/whatsapp" className="text-sm font-medium text-indigo-700 hover:text-indigo-800">
        WhatsApp으로 돌아가기
      </Link>
      <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">빠른 답장</h1>
      <p className="text-sm text-gray-600">
        채팅 페이지에서 한 번에 보내는 문구입니다. 버튼 이름은 한국어로, 문구는 손님에게 가는 영어로 써 주세요.
      </p>
      {editable ? (
        <QuickReplyManager replies={replies} />
      ) : (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          빠른 답장 표가 아직 없어 기본 문구를 쓰고 있습니다. 마이그레이션 2026-12-03-whatsapp-quick-replies.sql을 적용하면 편집할 수 있습니다.
        </p>
      )}
    </div>
  );
}
