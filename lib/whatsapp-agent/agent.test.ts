import { describe, expect, it } from "vitest";
import { SAME_DAY_NOTE, outgoingText, runAgentTurn, type AgentTurnInput } from "./agent";
import { DECLINE_TEXT, goshiwonIntro, MEN_ONLY_CHECK } from "./facts";
import type { LlmClient, LlmRequest } from "./llm";
import { CATEGORIES, type Category, type Understanding } from "./types";

const allOn = Object.fromEntries(CATEGORIES.map((c) => [c, true])) as Record<Category, boolean>;

function fakeLlm(understanding: Partial<Understanding>, reply: string, calls: LlmRequest[] = []): LlmClient {
  return {
    label: "fake",
    async json(req) {
      calls.push(req);
      const data = req.schemaName === "understanding"
        ? { categories: ["location"], needs_human: false, men_only_signal: "none", guest_language: "en", room_slug: null, check_in: null, check_out: null, reason_ko: "없음", summary_ko: "", guest_message_ko: "", ...understanding }
        : { reply };
      return { data, usage: { inputTokens: 10, cachedInputTokens: 0, outputTokens: 2 }, latencyMs: 1 };
    },
  };
}

function base(llm: LlmClient, state: Partial<AgentTurnInput["state"]> = {}): AgentTurnInput {
  return {
    llm,
    knowledgePack: "Economy Room $11 per night (~₩16,000). Deposit $70.",
    settings: { mode: "live", autoSend: allOn },
    state: { menOnlyState: "confirmed", botState: "active", isFirstContact: false, linkedBooking: null, ...state },
    messages: [{ from: "guest", text: "Where are you?", pending: true }],
    rooms: [{ name: "Economy Room", slug: "economy-room", nightly_rate_usd: 11, long_stay_discount: 0.4 }],
    siteUrl: "https://goshiwonseoul.com",
    today: "2026-11-18",
    forbidden: ["701"],
  };
}

describe("runAgentTurn", () => {
  it("sends a clean answer", async () => {
    const r = await runAgentTurn(base(fakeLlm({}, "We're near Noryangjin Station.")));
    expect(r.decision.outcome).toBe("send");
    expect(r.outgoing).toBe("We're near Noryangjin Station.");
  });

  it("puts the knowledge pack first in both calls (cache-friendly)", async () => {
    const calls: LlmRequest[] = [];
    await runAgentTurn(base(fakeLlm({}, "Hi", calls)));
    expect(calls).toHaveLength(2);
    expect(calls[0].system.startsWith("Economy Room")).toBe(true);
    expect(calls[1].system.startsWith("Economy Room")).toBe(true);
  });

  it("appends the men-only check on first contact", async () => {
    const r = await runAgentTurn(base(fakeLlm({}, "We're near Noryangjin Station."), { menOnlyState: "unasked", isFirstContact: true }));
    expect(r.outgoing).toContain(MEN_ONLY_CHECK);
  });

  it("hands off when the reply invents a price", async () => {
    const r = await runAgentTurn(base(fakeLlm({ categories: ["pricing"] }, "For you, $8 a night!")));
    expect(r.decision.outcome).toBe("draft");
    expect(r.outgoing).toBeNull();
    expect(r.guardProblems[0]).toMatch(/amount/);
  });

  it("quotes from the calculator when room and dates are given", async () => {
    const r = await runAgentTurn(base(fakeLlm({ categories: ["pricing"], room_slug: "economy-room", check_in: "2026-12-01", check_out: "2026-12-15" }, "14 nights in the Economy Room come to $154, plus the $70 deposit: $224 in total.")));
    expect(r.quote?.ok).toBe(true);
    expect(r.decision.outcome).toBe("send");
  });

  it("sends the fixed decline", async () => {
    const r = await runAgentTurn(base(fakeLlm({ categories: ["men_only"], men_only_signal: "declined" }, "whatever"), { menOnlyState: "asked" }));
    expect(r.outgoing).toBe(DECLINE_TEXT);
  });

  it("a decline skips the reply call (its draft would be thrown away)", async () => {
    const calls: LlmRequest[] = [];
    const r = await runAgentTurn(
      base(fakeLlm({ categories: ["men_only"], men_only_signal: "declined" }, "whatever", calls), { menOnlyState: "asked" }),
    );
    expect(r.decision.outcome).toBe("send_decline");
    expect(r.outgoing).toBe(DECLINE_TEXT);
    expect(calls.map((c) => c.schemaName)).toEqual(["understanding"]);
    expect(r.draft).toBe("");
  });

  it("a decline that won't be sent (auto-send off) still gets a draft for the manager", async () => {
    const calls: LlmRequest[] = [];
    const input = base(fakeLlm({ categories: ["men_only"], men_only_signal: "declined" }, "Sorry, men only.", calls), { menOnlyState: "asked" });
    const r = await runAgentTurn({ ...input, settings: { ...input.settings, autoSend: { ...input.settings.autoSend, men_only: false } } });
    expect(r.decision.outcome).toBe("draft");
    expect(calls.map((c) => c.schemaName)).toEqual(["understanding", "reply"]);
    expect(r.draft).toBe("Sorry, men only.");
  });

  it("an LLM failure is a handoff, not a crash", async () => {
    const broken: LlmClient = { label: "x", json: async () => { throw new Error("timeout"); } };
    const r = await runAgentTurn(base(broken));
    expect(r.decision.outcome).toBe("draft");
    expect(r.error).toBe("timeout");
  });
});

describe("goshiwon intro", () => {
  const base = { markRead: true, newMenOnlyState: "asked" as const, reasons: [] };
  const intro = goshiwonIntro("https://example.com");

  it("goes between the answer and the men-only check", () => {
    expect(outgoingText({ ...base, outcome: "send", appendMenOnlyCheck: true }, "Hi!", { intro })).toBe(
      `Hi!\n\n${intro}\n\n${MEN_ONLY_CHECK}`,
    );
    expect(outgoingText({ ...base, outcome: "send", appendMenOnlyCheck: false }, "Hi!")).toBe("Hi!");
  });

  it("same-day check-in: the reply, then the fixed 'we'll check' line", () => {
    expect(outgoingText({ ...base, outcome: "send_same_day", appendMenOnlyCheck: false }, "We're in Noryangjin.")).toBe(
      `We're in Noryangjin.\n\n${SAME_DAY_NOTE}`,
    );
  });

  it("links the website's goshiwon guide and names no ID document", () => {
    expect(intro).toContain("https://example.com/guides/what-is-a-goshiwon");
    expect(intro).not.toMatch(/passport|\bid\b|여권/i);
  });
});

describe("open booking requests", () => {
  const req = {
    id: "11111111-1111-1111-1111-111111111111",
    status: "new" as const,
    check_in_date: "2026-12-04",
    check_out_date: "2026-12-26",
    room_name: "Private Shower & Toilet Room",
    bedding_prepaid: true,
    estimated_total: 525,
    verified: false,
    created_at: "2026-11-17T15:02:19Z",
  };
  const older = { ...req, id: "22222222-2222-2222-2222-222222222222", room_name: "Economy Room", estimated_total: 310, created_at: "2026-11-16T12:00:00Z" };

  it("lists each request with its total (bedding included) and verification", async () => {
    const calls: LlmRequest[] = [];
    await runAgentTurn(base(fakeLlm({ categories: ["pricing"] }, "Your total is $525.", calls), { linkedBooking: req, openBookings: [req, older] }));
    expect(calls[1].user).toContain("Request A (sent 2026-11-17): Private Shower & Toilet Room, 2026-12-04 to 2026-12-26");
    expect(calls[1].user).toContain("total to prepay: $525 (includes the $15 bedding set and the $70 refundable deposit)");
    expect(calls[1].user).toContain("VERIFY LINK placeholder: [VERIFY_LINK_A]");
    expect(calls[1].user).toContain("Request B");
  });

  it("may quote the request's own total", async () => {
    const r = await runAgentTurn(base(fakeLlm({ categories: ["pricing"] }, "Your total is $525, including the bedding set and the $70 deposit."), { linkedBooking: req, openBookings: [req] }));
    expect(r.guardProblems).toEqual([]);
    expect(r.decision.outcome).toBe("send");
  });

  it("turns the offered placeholder into one the sender fills in", async () => {
    const r = await runAgentTurn(base(fakeLlm({ categories: ["booking_how_to"] }, "Thanks! Please complete the booking verification:\n[VERIFY_LINK_A]"), { linkedBooking: req, openBookings: [req, older] }));
    expect(r.outgoing).toContain("[VERIFY_LINK]");
    expect(r.outgoing).not.toContain("[VERIFY_LINK_A]");
    expect(r.verifyLinkRequestId).toBe(req.id);
  });

  it("hands off when the reply uses a placeholder it wasn't offered", async () => {
    const done = { ...req, verified: true };
    const r = await runAgentTurn(base(fakeLlm({ categories: ["booking_how_to"] }, "Please verify:\n[VERIFY_LINK_A]"), { linkedBooking: done, openBookings: [done] }));
    expect(r.decision.outcome).toBe("draft");
    expect(r.guardProblems.join()).toMatch(/verification link not offered/);
    expect(r.verifyLinkRequestId).toBeNull();
  });
});

describe("speaks as 'we'", () => {
  it("in the holding message", () => {
    const text = outgoingText({ outcome: "send_check_only", markRead: false, appendMenOnlyCheck: true, newMenOnlyState: "asked", reasons: [] }, "x");
    expect(text).toContain("We'll get back to you soon.");
    expect(text).not.toMatch(/manager/i);
  });
});
