import { describe, expect, it } from "vitest";
import { waPhoneOf } from "./admin-queries";

describe("request ↔ chat matching", () => {
  it("turns the form's number into the chat's stored number", () => {
    expect(waPhoneOf("+821039078924")).toBe("821039078924");
    expect(waPhoneOf("+82 10-3907-8924")).toBe("821039078924");
    expect(waPhoneOf(null)).toBeNull();
    expect(waPhoneOf("")).toBeNull();
  });
});
