import { describe, expect, it } from "vitest";
import { bookingRequestMessage, bookingWhatsAppUrl } from "./whatsapp-link";
import { siteConfig } from "./site-data";

const req = {
  guest_name: "Alex Kim",
  guest_email: "alex@example.com",
  room_name: "Economy Room",
  check_in_date: "2026-12-09",
  check_out_date: "2026-12-30",
  guest_count: 1,
  bedding_prepaid: true,
  notes: "Arriving late, around 10 PM",
};

describe("booking WhatsApp link", () => {
  it("writes out everything from the form", () => {
    const m = bookingRequestMessage(req);
    expect(m).toContain("Name: Alex Kim");
    expect(m).toContain("Email: alex@example.com");
    expect(m).toContain("Room: Economy Room");
    expect(m).toContain("Check-out: 2026-12-30 (21 nights)");
    expect(m).toContain("Bedding set: Yes");
    expect(m).toContain("Notes: Arriving late, around 10 PM");
  });

  it("leaves out empty notes", () => {
    expect(bookingRequestMessage({ ...req, notes: "  " })).not.toContain("Notes:");
  });

  it("prefills the chat when the business number is set", () => {
    const url = bookingWhatsAppUrl(req, "+82 10-0000-0000");
    expect(url.startsWith("https://wa.me/821000000000?text=")).toBe(true);
    expect(decodeURIComponent(url.split("text=")[1])).toContain("Room: Economy Room");
  });

  it("falls back to the short link without a number", () => {
    expect(bookingWhatsAppUrl(req, "")).toBe(siteConfig.whatsapp);
  });
});

describe("confirmation email WhatsApp button", async () => {
  const { buildGuestConfirmationHtml } = await import("./email");
  const data = {
    ...req,
    estimated_total: 385,
    breakdown: { nights: 21, nightlyRate: 15, nightsSubtotal: 315, totalSaving: 0, savingLabel: "", total: 385 } as never,
    notes: "",
  };
  it("is there for guests with WhatsApp", () => {
    expect(buildGuestConfirmationHtml(data)).toContain("Contact us on WhatsApp");
  });
  it("is left out for guests who don't use WhatsApp", () => {
    const html = buildGuestConfirmationHtml({ ...data, has_whatsapp: false });
    expect(html).not.toContain("Contact us on WhatsApp");
    expect(html).toContain("contact you by email");
    expect(html).toContain("Have WhatsApp after all?");
    expect(html).not.toContain("Two steps");
  });
  it("numbers WhatsApp (1) and verification (2) when there is a verify link", () => {
    const html = buildGuestConfirmationHtml({ ...data, verify_url: "https://x.test/verify/abc" });
    expect(html).toContain("Two steps to finish your booking");
    expect(html.indexOf("Message us on WhatsApp")).toBeLessThan(html.indexOf("Finish your identity verification"));
    expect(html).toContain("Now or later");
  });
  it("has a different subject for each case", async () => {
    const { guestConfirmationSubject } = await import("./email");
    expect(guestConfirmationSubject(data)).toContain("2 steps");
    expect(guestConfirmationSubject({ ...data, has_whatsapp: false })).not.toContain("2 steps");
  });
});
