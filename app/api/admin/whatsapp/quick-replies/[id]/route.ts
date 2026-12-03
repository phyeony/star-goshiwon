import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminUserOrNull } from "@/lib/supabase-server";
import { quickReplyInput, quickReplyProblems } from "@/lib/whatsapp/quick-replies";
import { deleteQuickReply, moveQuickReply, updateQuickReply } from "@/lib/whatsapp/quick-reply-store";

const patchBody = z.union([quickReplyInput, z.object({ move: z.enum(["up", "down"]) })]);
const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

/** Edits a quick reply, or moves it up/down ({ move }). */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await getAdminUserOrNull())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const parsed = patchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  if ("move" in parsed.data) {
    await moveQuickReply(id, parsed.data.move);
    return NextResponse.json({ ok: true });
  }
  const problems = quickReplyProblems(parsed.data);
  if (problems.length) return NextResponse.json({ error: "invalid_reply", problems }, { status: 400 });
  if (!(await updateQuickReply(id, parsed.data))) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await getAdminUserOrNull())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id) || !(await deleteQuickReply(id))) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
