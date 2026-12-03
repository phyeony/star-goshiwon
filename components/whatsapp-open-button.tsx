"use client";

// Opens the prefilled WhatsApp chat (business number + the guest's request).
// A button, not <a href>: analytics record link targets on click (PostHog
// autocapture keeps the href; GA's outbound-click tracking sends link_url),
// and this URL holds the business number and the guest's name and email.
// ph-no-capture keeps PostHog from recording the click at all.
export function WhatsAppOpenButton({
  url,
  className,
  children,
}: {
  url: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
      className={`ph-no-capture ${className ?? ""}`}
    >
      {children}
    </button>
  );
}
