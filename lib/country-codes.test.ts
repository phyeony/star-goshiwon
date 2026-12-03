import { describe, expect, it } from "vitest";
import { countryByIso, countryFromLocale, joinPhone, searchCountries } from "./country-codes";
import { normalizeE164 } from "./phone";

describe("searchCountries", () => {
  it("finds by name, ISO code and calling code", () => {
    expect(searchCountries("korea").map((c) => c.iso)).toEqual(["KR"]);
    expect(searchCountries("gb")[0].iso).toBe("GB");
    expect(searchCountries("+44")[0].code).toBe("44");
    expect(searchCountries("82")[0].iso).toBe("KR");
  });
  it("returns everything for an empty search", () => {
    expect(searchCountries("").length).toBeGreaterThan(200);
  });
});

describe("countryFromLocale", () => {
  it("reads the region from a browser language tag", () => {
    expect(countryFromLocale("en-GB")).toBe("GB");
    expect(countryFromLocale("ko-KR")).toBe("KR");
    expect(countryFromLocale("en")).toBeUndefined();
  });
});

describe("joinPhone", () => {
  const gb = countryByIso("GB");
  it("adds the picked code and drops the trunk 0", () => {
    expect(normalizeE164(joinPhone(gb, "07700 900123"))).toBe("+447700900123");
    expect(normalizeE164(joinPhone(countryByIso("KR"), "010-1234-5678"))).toBe("+821012345678");
  });
  it("keeps Italy's leading 0", () => {
    expect(joinPhone(countryByIso("IT"), "06 1234 5678")).toBe("+39 06 1234 5678");
  });
  it("lets a typed + or 00 number win", () => {
    expect(joinPhone(gb, "+1 415 555 0100")).toBe("+1 415 555 0100");
    expect(joinPhone(gb, "0033 6 12 34 56 78")).toBe("0033 6 12 34 56 78");
  });
  it("is empty when nothing is typed", () => {
    expect(joinPhone(gb, "  ")).toBe("");
  });
});
