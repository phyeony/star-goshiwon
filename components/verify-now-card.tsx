"use client";

import { useEffect, useState } from "react";

// Kept in this tab's sessionStorage by the booking form, never in a URL
// (analytics records URLs). Missing (another tab, a reload much later):
// the guest uses the link in the confirmation email instead.
export const verifyUrlKey = (requestId: string) => `verify-url:${requestId}`;

/** "Now or later" identity verification on the request success page. */
export function VerifyNowCard({
  requestId,
  email,
  step,
  showLaterTag,
}: {
  requestId: string;
  email: string;
  /** Shows a numbered badge when the card is one of several next steps. */
  step?: number;
  /** Adds a "Now or later" tag next to the heading. */
  showLaterTag?: boolean;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [later, setLater] = useState(false);

  useEffect(() => {
    try {
      setUrl(window.sessionStorage.getItem(verifyUrlKey(requestId)));
    } catch {
      setUrl(null);
    }
  }, [requestId]);

  return (
    <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-6 text-left mb-6">
      <div className="flex items-start gap-3">
        {step && (
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">
            {step}
          </span>
        )}
        <div>
          <h2 className="text-lg font-semibold text-indigo-900">Finish your identity verification</h2>
          {showLaterTag && (
            <span className="mt-1 inline-block rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200">
              Now or later
            </span>
          )}
        </div>
      </div>
      <p className="mt-2 text-sm text-indigo-800">
        We need it before we can approve your booking. You can do it now, or later once your questions are answered.
        It takes about a minute.
      </p>
      {later ? (
        <p className="mt-4 text-sm text-indigo-800">
          No problem. We&apos;ve emailed the link to <strong>{email}</strong>, so you can do it any time.
        </p>
      ) : (
        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          {url && (
            <a
              href={url}
              rel="noreferrer"
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700"
            >
              Verify now
            </a>
          )}
          <button
            type="button"
            onClick={() => setLater(true)}
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg text-sm font-medium text-indigo-800 border border-indigo-300 bg-white hover:bg-indigo-50"
          >
            {url ? "I'll do it later" : "Use the link in your email"}
          </button>
        </div>
      )}
    </div>
  );
}
