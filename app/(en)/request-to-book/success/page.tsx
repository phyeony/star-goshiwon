import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getBookingRequestById } from "@/lib/queries";
import { calculateEstimate, roomTier } from "@/lib/pricing";
import { RequestSuccess } from "@/components/request-success";

export const metadata: Metadata = {
  title: "Request Sent",
  // Per-guest page (their details and our WhatsApp number): never indexed,
  // and no Referer to other sites.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function SuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const { id } = await searchParams;
  if (!id) notFound();

  const request = await getBookingRequestById(id);
  if (!request) notFound();

  // Recompute price breakdown from stored room slug + dates + bedding flag.
  // Wrapped in try/catch so older requests with retired room slugs still render.
  let breakdown: ReturnType<typeof calculateEstimate> | null = null;
  try {
    if (request.rooms) {
      breakdown = calculateEstimate(
        roomTier(request.rooms),
        request.check_in_date,
        request.check_out_date,
        { beddingPrepaid: request.bedding_prepaid },
      );
    }
  } catch {
    breakdown = null;
  }

  return <RequestSuccess request={request} breakdown={breakdown} />;
}
