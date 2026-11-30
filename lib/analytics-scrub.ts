// Keeps secret link tokens out of analytics. The booking verification link
// (/verify?r=&t=) and the payment link (?payment_token=) carry a token in the
// query string; anyone holding it can open that page. Analytics tools record
// the full page URL and referrer, so we replace those values before sending.

export const SECRET_PARAMS = ["t", "token", "payment_token"];
const REDACTED = "redacted";

/** Returns the URL with secret query params replaced. Non-URLs come back unchanged. */
export function scrubUrl(value: string): string {
  if (!value.includes("?")) return value;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return value;
  }
  let changed = false;
  for (const name of SECRET_PARAMS) {
    if (url.searchParams.has(name)) {
      url.searchParams.set(name, REDACTED);
      changed = true;
    }
  }
  return changed ? url.toString() : value;
}

/** Scrubs every URL-looking string in an object, recursively. */
export function scrubValue<T>(value: T): T {
  if (typeof value === "string") return scrubUrl(value) as T;
  if (Array.isArray(value)) return value.map(scrubValue) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = scrubValue(v);
    return out as T;
  }
  return value;
}

