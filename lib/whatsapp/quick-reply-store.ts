// Reads and writes the manager's quick replies (whatsapp_quick_replies).
// Server only (service-role client).

import { getSupabaseServiceClient } from "@/lib/supabase";
import { DEFAULT_QUICK_REPLIES, type QuickReply } from "./quick-replies";

const db = () => getSupabaseServiceClient();
const COLUMNS = "id, label, body, asks_men_only, sort_order";

/** PostgREST error for a table that doesn't exist yet (before the migration). */
function isMissingTable(error: { code?: string } | null): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

/** In button order. Falls back to the built-in set until the migration ran. */
export async function listQuickReplies(): Promise<{ replies: QuickReply[]; editable: boolean }> {
  const { data, error } = await db()
    .from("whatsapp_quick_replies")
    .select(COLUMNS)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) {
    if (isMissingTable(error)) return { replies: DEFAULT_QUICK_REPLIES, editable: false };
    throw new Error(error.message);
  }
  return { replies: (data ?? []) as QuickReply[], editable: true };
}

export async function getQuickReply(id: string): Promise<QuickReply | null> {
  const fallback = DEFAULT_QUICK_REPLIES.find((q) => q.id === id);
  if (fallback) return fallback;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db().from("whatsapp_quick_replies").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as QuickReply | null) ?? null;
}

export async function createQuickReply(input: { label: string; body: string; asks_men_only: boolean }): Promise<string> {
  const { data: last } = await db()
    .from("whatsapp_quick_replies")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1);
  const sort_order = ((last?.[0]?.sort_order as number | undefined) ?? 0) + 10;
  const { data, error } = await db()
    .from("whatsapp_quick_replies")
    .insert({ label: input.label.trim(), body: input.body.trim(), asks_men_only: input.asks_men_only, sort_order })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

export async function updateQuickReply(
  id: string,
  input: { label: string; body: string; asks_men_only: boolean },
): Promise<boolean> {
  const { data, error } = await db()
    .from("whatsapp_quick_replies")
    .update({
      label: input.label.trim(),
      body: input.body.trim(),
      asks_men_only: input.asks_men_only,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export async function deleteQuickReply(id: string): Promise<boolean> {
  const { data, error } = await db().from("whatsapp_quick_replies").delete().eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/** Swaps a reply with its neighbour above ("up") or below ("down"). */
export async function moveQuickReply(id: string, direction: "up" | "down"): Promise<void> {
  const { replies } = await listQuickReplies();
  const i = replies.findIndex((q) => q.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= replies.length) return;
  // Renumber everything so equal sort_orders can't get stuck.
  const order = [...replies];
  [order[i], order[j]] = [order[j], order[i]];
  for (const [n, q] of order.entries()) {
    const sort_order = (n + 1) * 10;
    if (q.sort_order !== sort_order) {
      const { error } = await db().from("whatsapp_quick_replies").update({ sort_order }).eq("id", q.id);
      if (error) throw new Error(error.message);
    }
  }
}
