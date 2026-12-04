import { describe, expect, it } from "vitest";
import { isSimulatedPhone } from "./simulator";
import { CASES } from "@/scripts/whatsapp-eval/cases";
import {
  isSampleChat,
  nextSampleRound,
  parseSamplePhone,
  sampleBookings,
  sampleCases,
  sampleChats,
  sampleMessageType,
  sampleNote,
} from "./sample-chats";

describe("sample chats", () => {
  const chats = sampleChats(2);

  it("one test chat per eval case", () => {
    expect(chats.length).toBe(sampleCases().length);
    expect(chats.length).toBe(CASES.length);
    expect(new Set(chats.map((c) => c.waPhone)).size).toBe(chats.length);
  });

  it("never uses a real number, so nothing can reach WhatsApp", () => {
    for (const c of chats) {
      expect(isSimulatedPhone(c.waPhone)).toBe(true);
      expect(isSampleChat(c.waPhone)).toBe(true);
      expect(c.messages.length).toBeGreaterThan(0);
    }
  });

  it("a chat that isn't a first contact starts with an earlier hello", () => {
    for (const c of chats) {
      const original = sampleCases().find((x) => x.id === c.caseId)!;
      if (original.state?.isFirstContact === false) expect(c.history.length).toBeGreaterThan(0);
    }
  });

  it("numbers rounds so earlier ones are kept", () => {
    expect(parseSamplePhone(chats[0].waPhone)).toEqual({ round: 2, caseId: chats[0].caseId });
    expect(parseSamplePhone("sim-sample-first-contact")).toEqual({ round: 0, caseId: "first-contact" });
    expect(parseSamplePhone("sim-hyun")).toBeNull();
    expect(nextSampleRound([])).toBe(1);
    expect(nextSampleRound(["sim-sample-x", "sim-sample-r3-y", "sim-sample-r1-z"])).toBe(4);
  });

  it("makes the case's booking requests once each, linking the stored one", () => {
    const which = sampleBookings(CASES.find((c) => c.id === "request-which-one")!);
    expect(which).toHaveLength(2);
    expect(which.filter((b) => b.linked)).toHaveLength(1);
    expect(which[0].estimatedTotal).toBe(525);
    expect(sampleBookings(CASES.find((c) => c.id === "cooking")!)).toEqual([]);
  });

  it("keeps a confirmed guest staying on the day the sample runs", () => {
    const resident = CASES.find((c) => c.id === "resident-washing-machine")!;
    const [stay] = sampleBookings(resident, "2027-01-05");
    expect(stay.status).toBe("confirmed");
    expect(stay.checkIn <= "2027-01-05" && stay.checkOut >= "2027-01-05").toBe(true);
    // Requests keep their dates: the guest's messages name them.
    const [request] = sampleBookings(CASES.find((c) => c.id === "request-sent-ack")!, "2027-01-05");
    expect(request.checkIn).toBe("2026-12-10");
  });

  it("turns [image] into a media message", () => {
    expect(sampleMessageType("[image]")).toEqual({ type: "image", body: "" });
    expect(sampleMessageType("Hi")).toEqual({ type: "text", body: "Hi" });
  });

  it("shows what the sample tests", () => {
    expect(sampleNote(chats[0].waPhone)).toBeTruthy();
    expect(sampleNote("821012345678")).toBeNull();
  });
});
