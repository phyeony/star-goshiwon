import { afterEach, describe, expect, it } from "vitest";
import { buildFireText, isAutopostConfigured } from "./facebook-autopost";

describe("buildFireText", () => {
  it("lists the group, the post text and the photos in order", () => {
    const text = buildFireText({
      groupName: "Foreigners in Seoul",
      groupUrl: "https://www.facebook.com/groups/307426043461393/",
      postTitle: "짧은 버전",
      postBody: "Private rooms in Seoul",
      photoUrls: ["https://example.com/a.webp", "https://example.com/b.webp"],
    });
    expect(text).toContain("Group: Foreigners in Seoul");
    expect(text).toContain("Group URL: https://www.facebook.com/groups/307426043461393/");
    expect(text).toContain("1. https://example.com/a.webp\n2. https://example.com/b.webp");
    expect(text).toContain("-----\nPrivate rooms in Seoul\n-----");
  });

  it("says when there are no photos", () => {
    const text = buildFireText({ groupName: "g", groupUrl: "u", postTitle: "t", postBody: "b", photoUrls: [] });
    expect(text).toContain("Photos to attach:\n(none)");
  });
});

describe("isAutopostConfigured", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it("needs both a routine fire URL and a token", () => {
    process.env.FB_ROUTINE_FIRE_URL = "https://api.anthropic.com/v1/claude_code/routines/trig_1/fire";
    delete process.env.FB_ROUTINE_TOKEN;
    expect(isAutopostConfigured()).toBe(false);
    process.env.FB_ROUTINE_TOKEN = "tok";
    expect(isAutopostConfigured()).toBe(true);
  });

  it("rejects a fire URL on another host", () => {
    process.env.FB_ROUTINE_FIRE_URL = "https://evil.example.com/v1/claude_code/routines/trig_1/fire";
    process.env.FB_ROUTINE_TOKEN = "tok";
    expect(isAutopostConfigured()).toBe(false);
  });
});
