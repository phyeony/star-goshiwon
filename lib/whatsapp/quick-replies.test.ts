import { describe, expect, it } from "vitest";
import {
  DEFAULT_QUICK_REPLIES,
  LINK_PLACEHOLDER,
  canSendText,
  quickReplyProblems,
  renderQuickReply,
  sendsVerificationLink,
} from "./quick-replies";

describe("quick replies", () => {
  const now = new Date("2026-11-21T12:00:00Z");

  it("only allows a normal text inside the guest's 24-hour window", () => {
    expect(canSendText("2026-11-21T02:00:00Z", now)).toBe(true);
    expect(canSendText("2026-11-20T12:05:00Z", now)).toBe(false); // too close to the edge
    expect(canSendText(null, now)).toBe(false);
    expect(canSendText("garbage", now)).toBe(false);
  });

  it("fills in the link and the site, or shows a placeholder in previews", () => {
    const body = "Please verify:\n{verification_link}\nMore: {site}/guides";
    expect(sendsVerificationLink(body)).toBe(true);
    expect(renderQuickReply(body, { link: "https://x.test/verify/1", site: "https://x.test/" })).toBe(
      "Please verify:\nhttps://x.test/verify/1\nMore: https://x.test/guides",
    );
    expect(renderQuickReply(body, { site: "https://x.test" })).toContain(LINK_PLACEHOLDER);
    expect(sendsVerificationLink("Thanks!")).toBe(false);
  });

  it("refuses ID-document words, unknown placeholders and two links", () => {
    expect(quickReplyProblems({ label: "인증", body: "Please send a photo of your passport." })[0]).toMatch(/WhatsApp 정책/);
    expect(quickReplyProblems({ label: "x", body: "Hi {name}" })[0]).toMatch(/\{name\}/);
    expect(quickReplyProblems({ label: "x", body: "{verification_link} {verification_link}" })[0]).toMatch(/한 번만/);
    expect(quickReplyProblems({ label: "", body: "" })).toHaveLength(2);
    expect(quickReplyProblems({ label: "확인 후 답장", body: "We'll check and get back to you." })).toEqual([]);
  });

  it("the built-in set is valid, English, and never names an ID document", () => {
    for (const q of DEFAULT_QUICK_REPLIES) {
      expect(quickReplyProblems(q)).toEqual([]);
      expect(renderQuickReply(q.body)).not.toMatch(/[가-힣]|passport|\bid\b|identity (?!verification)/i);
    }
    expect(DEFAULT_QUICK_REPLIES.filter((q) => sendsVerificationLink(q.body))).toHaveLength(2);
    expect(DEFAULT_QUICK_REPLIES.find((q) => q.asks_men_only)?.label).toBe("남성 확인");
  });
});
