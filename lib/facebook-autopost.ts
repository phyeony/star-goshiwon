// "지금 게시" on the 페이스북 홍보 admin page: starts a Claude Code cloud
// scheduled task (routine) through its API trigger. The routine opens the
// group in Chrome on the owner's Mac (Claude in Chrome), fills in the post as
// the Star Goshiwon Page and waits for the owner before it is published.
//
// Server-only: reads the routine's fire URL and bearer token from env.
//   FB_ROUTINE_FIRE_URL  https://api.anthropic.com/v1/claude_code/routines/<trig_id>/fire
//   FB_ROUTINE_TOKEN     the routine's API token (shown once when generated)

const FIRE_URL_PREFIX = "https://api.anthropic.com/v1/claude_code/routines/";

export interface AutopostRequest {
  groupName: string;
  groupUrl: string;
  postTitle: string;
  postBody: string;
  /** Public URLs of the photos to attach, in order. */
  photoUrls: string[];
}

export interface FireResult {
  sessionUrl: string | null;
}

function config(): { url: string; token: string } | null {
  const url = process.env.FB_ROUTINE_FIRE_URL?.trim() ?? "";
  const token = process.env.FB_ROUTINE_TOKEN?.trim() ?? "";
  if (!url.startsWith(FIRE_URL_PREFIX) || !url.endsWith("/fire") || !token) return null;
  return { url, token };
}

export function isAutopostConfigured(): boolean {
  return config() !== null;
}

/**
 * The run-specific context sent as the routine's `text`. The routine's saved
 * prompt tells Claude to use this block for which group and which post.
 */
export function buildFireText(req: AutopostRequest): string {
  const photos = req.photoUrls.length
    ? req.photoUrls.map((u, i) => `${i + 1}. ${u}`).join("\n")
    : "(none)";
  return [
    "Facebook group post request from the Star Goshiwon admin page.",
    "",
    `Group: ${req.groupName}`,
    `Group URL: ${req.groupUrl}`,
    `Post variant: ${req.postTitle}`,
    "",
    "Photos to attach:",
    photos,
    "",
    "Post text:",
    "-----",
    req.postBody,
    "-----",
  ].join("\n");
}

export async function fireAutopost(req: AutopostRequest): Promise<FireResult> {
  const cfg = config();
  if (!cfg) throw new Error("autopost is not configured");
  const res = await fetch(cfg.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "anthropic-beta": "experimental-cc-routine-2026-04-01",
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text: buildFireText(req) }),
    cache: "no-store",
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`routine fire failed: ${res.status} ${detail.slice(0, 300)}`);
  }
  const data = (await res.json().catch(() => ({}))) as { claude_code_session_url?: unknown };
  const sessionUrl =
    typeof data.claude_code_session_url === "string" &&
    data.claude_code_session_url.startsWith("https://claude.ai/")
      ? data.claude_code_session_url
      : null;
  return { sessionUrl };
}
