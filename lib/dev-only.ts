import { notFound } from "next/navigation";

/**
 * Call at the top of every /dev page. The dev layout's notFound() alone isn't
 * enough: Next still renders the page and ships its HTML inside the 404
 * response (seen on /dev/email-preview, which carried the sample email).
 */
export function devOnly(): void {
  if (process.env.NODE_ENV === "production") notFound();
}
