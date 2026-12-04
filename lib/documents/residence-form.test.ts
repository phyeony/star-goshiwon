import fontkit from "@pdf-lib/fontkit";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { fillResidenceForm, residenceFormText } from "./residence-form";
import {
  BLANK_RESIDENCE_FORMS,
  RESIDENCE_FORM_FONT,
} from "./residence-form-assets.generated";

const fromBase64 = (b64: string) =>
  Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));

describe("residence form", () => {
  it("has a glyph for every character it prints", () => {
    const font = fontkit.create(Buffer.from(fromBase64(RESIDENCE_FORM_FONT)));
    const printed = Object.values(residenceFormText()).join("");
    const missing = [...new Set(printed)].filter(
      (ch) => !font.hasGlyphForCodePoint(ch.codePointAt(0)!)
    );
    // Missing glyphs: re-run scripts/residence-forms/build-assets.py.
    expect(missing).toEqual([]);
  });

  it.each(["en", "zh"] as const)("builds a one-page %s PDF", async (lang) => {
    const bytes = await fillResidenceForm(lang, {
      form: fromBase64(BLANK_RESIDENCE_FORMS[lang]),
      font: fromBase64(RESIDENCE_FORM_FONT),
      stamp: null,
    });
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
  });
});
