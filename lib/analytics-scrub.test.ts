import { describe, expect, it } from "vitest";
import { scrubUrl, scrubValue } from "./analytics-scrub";

describe("scrubUrl", () => {
  it("redacts the verification token but keeps the path and request id", () => {
    expect(scrubUrl("https://example.com/verify?r=abc&t=secret123")).toBe(
      "https://example.com/verify?r=abc&t=redacted",
    );
  });
  it("redacts payment tokens", () => {
    expect(scrubUrl("https://example.com/booking-payment/pay?request_id=1&payment_token=xyz")).toBe(
      "https://example.com/booking-payment/pay?request_id=1&payment_token=redacted",
    );
  });
  it("leaves other URLs and plain text alone", () => {
    expect(scrubUrl("https://example.com/rooms?room=a")).toBe("https://example.com/rooms?room=a");
    expect(scrubUrl("not a url ? t=1")).toBe("not a url ? t=1");
  });
});

describe("scrubValue", () => {
  it("scrubs PostHog-shaped events, including nested properties", () => {
    const event = {
      event: "$pageview",
      properties: {
        $current_url: "https://example.com/verify?r=abc&t=secret",
        $referrer: "https://example.com/verify?r=abc&t=secret",
        count: 3,
      },
      $set_once: { $initial_current_url: "https://example.com/verify?t=secret" },
    };
    const out = scrubValue(event);
    expect(JSON.stringify(out)).not.toContain("secret");
    expect(out.properties.count).toBe(3);
    expect(out.event).toBe("$pageview");
  });
});
