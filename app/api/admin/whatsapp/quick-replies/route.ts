import { NextRequest, NextResponse } from "next/server";
import { getAdminUserOrNull } from "@/lib/supabase-server";
import { quickReplyInput, quickReplyProblems } from "@/lib/whatsapp/quick-replies";
import { createQuickReply } from "@/lib/whatsapp/quick-reply-store";

/** Adds a quick reply (manager only). */
export async function POST(req: NextRequest) {
  if (!(await getAdminUserOrNull())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = quickReplyInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  const problems = quickReplyProblems(parsed.data);
  if (problems.length) return NextResponse.json({ error: "invalid_reply", problems }, { status: 400 });
  const id = await createQuickReply(parsed.data);
  return NextResponse.json({ ok: true, id });
}
