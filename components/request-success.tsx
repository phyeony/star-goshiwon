import Link from "next/link";
import type { BookingRequestWithRoom } from "@/lib/types";
import {
  formatUSD,
  formatApproxKRW,
  DEPOSIT_USD,
  type calculateEstimate,
} from "@/lib/pricing";
import { siteConfig } from "@/lib/site-data";
import { VerifyNowCard } from "@/components/verify-now-card";
import { bookingWhatsAppUrl } from "@/lib/whatsapp-link";
import { WhatsAppOpenButton } from "@/components/whatsapp-open-button";

// The page a guest sees after sending a booking request
// (app/(en)/request-to-book/success). Split out so it can be rendered with
// sample data for screenshots.
// The prefilled WhatsApp URL (business number + guest details) reaches the
// browser only on this page, and only as a prop of WhatsAppOpenButton.
export function RequestSuccess({
  request,
  breakdown,
}: {
  request: BookingRequestWithRoom;
  breakdown: ReturnType<typeof calculateEstimate> | null;
}) {
  const whatsappUrl = bookingWhatsAppUrl({
    guest_name: request.guest_name,
    guest_email: request.guest_email,
    room_name: request.rooms?.name || request.room_slug,
    check_in_date: request.check_in_date,
    check_out_date: request.check_out_date,
    guest_count: request.guest_count,
    bedding_prepaid: request.bedding_prepaid,
    notes: request.notes,
  });
  const summary = (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 text-left mb-6">
      <h2 className="text-lg font-semibold text-gray-900 mb-4">
        Request Summary
      </h2>
      <dl className="space-y-3">
        <div className="flex justify-between">
          <dt className="text-sm text-gray-500">Room</dt>
          <dd className="text-sm font-medium text-gray-900">
            {request.rooms?.name || request.room_slug}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-sm text-gray-500">Check-in</dt>
          <dd className="text-sm font-medium text-gray-900">
            {request.check_in_date}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-sm text-gray-500">Check-out</dt>
          <dd className="text-sm font-medium text-gray-900">
            {request.check_out_date}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-sm text-gray-500">Guests</dt>
          <dd className="text-sm font-medium text-gray-900">
            {request.guest_count}
          </dd>
        </div>
        {breakdown && breakdown.nights > 0 && (
          <div className="flex justify-between border-t border-gray-100 pt-3">
            <dt className="text-sm text-gray-500">
              {breakdown.nights} night{breakdown.nights > 1 ? "s" : ""} ×{" "}
              {formatUSD(breakdown.nightlyRate)}
            </dt>
            <dd className="text-sm font-medium text-gray-900">
              {formatUSD(breakdown.nightsSubtotal)}
            </dd>
          </div>
        )}
        {breakdown && breakdown.totalSaving > 0 && (
          <div className="flex justify-between">
            <dt className="text-sm text-green-700">
              {breakdown.savingLabel}
            </dt>
            <dd className="text-sm font-medium text-green-700">
              −{formatUSD(breakdown.totalSaving)}
            </dd>
          </div>
        )}
        {request.bedding_prepaid && (
          <div className="flex justify-between">
            <dt className="text-sm text-gray-500">Bedding set</dt>
            <dd className="text-sm font-medium text-gray-900">
              $15 prepaid
            </dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt className="text-sm text-gray-500">Refundable deposit</dt>
          <dd className="text-sm font-medium text-gray-900">
            {formatUSD(DEPOSIT_USD)} prepaid
          </dd>
        </div>
        <div className="flex justify-between border-t border-gray-200 pt-3">
          <dt className="text-sm font-semibold text-gray-900">
            Total to prepay
          </dt>
          <dd className="text-sm font-bold text-gray-900">
            {formatUSD(request.estimated_total)}
            <span className="ml-2 font-normal text-gray-500">
              {formatApproxKRW(request.estimated_total)}
            </span>
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-gray-500">
        The {formatUSD(DEPOSIT_USD)} deposit is refunded via PayPal at the
        end of your stay if the room is left undamaged.
      </p>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="max-w-xl mx-auto text-center">
        {/* The heading text is centred; the check hangs off its left edge. */}
        <div className="relative mx-auto mb-6 w-fit">
          <div className="absolute right-full top-1/2 mr-3 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-green-100">
            <svg
              className="h-6 w-6 text-green-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.5}
                d="M5 13l4 4L19 7"
              />
            </svg>
          </div>
          <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">
            Request Sent!
          </h1>
        </div>

        {summary}

        {request.whatsapp_number ? (
          <>
            <p className="mb-4 text-base font-medium text-gray-700">
              Two steps to finish your booking:
            </p>
            <div className="bg-green-50 border border-green-200 rounded-2xl p-6 text-left mb-6">
              <h2 className="flex items-center gap-3 text-lg font-semibold text-green-900">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-green-600 text-sm font-bold text-white">
                  1
                </span>
                Message us on WhatsApp
              </h2>
              <p className="mt-2 text-sm text-green-800">
                To finish your booking, message us on WhatsApp.
              </p>
              <WhatsAppOpenButton
                url={whatsappUrl}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-green-600 px-6 py-3 text-base font-semibold text-white shadow-sm hover:bg-green-700"
              >
                <WhatsAppIcon />
                Contact us on WhatsApp
              </WhatsAppOpenButton>
            </div>
            <VerifyNowCard requestId={request.id} email={request.guest_email} step={2} showLaterTag />
          </>
        ) : (
          <>
            <VerifyNowCard requestId={request.id} email={request.guest_email} />
            <p className="mb-6 text-sm text-gray-600">
              Have WhatsApp after all?{" "}
              <WhatsAppOpenButton url={whatsappUrl} className="font-medium text-green-700 underline">
                Message us on WhatsApp
              </WhatsAppOpenButton>{" "}
              and we can help you faster.
            </p>
          </>
        )}

        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
          <p className="text-sm text-yellow-800">
            <strong>This is not a confirmed booking yet.</strong>{" "}
            {request.whatsapp_number ? (
              <>
                We&apos;ll confirm it after we chat on WhatsApp and your
                verification is done. We&apos;ll also email updates to{" "}
                <strong>{request.guest_email}</strong>.
              </>
            ) : (
              <>
                We will review availability and contact you via email at{" "}
                <strong>{request.guest_email}</strong> within{" "}
                {siteConfig.responseTime}.
              </>
            )}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link
            href="/"
            className="inline-flex items-center justify-center px-6 py-3 border border-gray-300 rounded-lg text-base font-medium text-gray-700 bg-white hover:bg-gray-50 transition duration-150 ease-in-out"
          >
            Back to Home
          </Link>
          <Link
            href="/rooms"
            className="inline-flex items-center justify-center px-6 py-3 border border-transparent text-base font-medium rounded-lg text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition duration-150 ease-in-out"
          >
            Browse More Rooms
          </Link>
        </div>
      </div>
    </div>
  );
}

function WhatsAppIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.47-1.76-1.65-2.05-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.6-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.75-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.04 21.5h-.01a9.45 9.45 0 01-4.82-1.32l-.35-.21-3.58.94.96-3.49-.23-.36a9.43 9.43 0 01-1.45-5.03c0-5.22 4.25-9.47 9.48-9.47 2.53 0 4.9.99 6.7 2.78a9.42 9.42 0 012.77 6.7c0 5.22-4.25 9.46-9.47 9.46zm8.06-17.53A11.33 11.33 0 0012.04.63C5.76.63.65 5.73.65 12.01c0 2 .52 3.96 1.52 5.69L.55 23.5l5.94-1.56a11.36 11.36 0 005.44 1.38h.01c6.28 0 11.39-5.1 11.39-11.38 0-3.04-1.18-5.9-3.33-8.05z" />
      </svg>
  );
}
