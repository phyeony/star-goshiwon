import { describe, expect, it } from "vitest";
import { isSimulatedPhone } from "./simulator";
import { isSampleChat, sampleCases, sampleChats, sampleNote } from "./sample-chats";

describe("sample chats", () => {
  const chats = sampleChats();

  it("one test chat per case that needs no booking request", () => {
    expect(chats.length).toBe(sampleCases().length);
    expect(chats.length).toBeGreaterThan(20);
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

  it("shows what the sample tests", () => {
    expect(sampleNote(chats[0].waPhone)).toBeTruthy();
    expect(sampleNote("821012345678")).toBeNull();
  });
});
