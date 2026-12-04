// HiKorea's official 거주/숙소제공 확인서 ([개정 2024. 5.], 영문병기 and
// 중문병기) with our details printed on top. The filled PDF is never stored:
// it is built here, in memory, each time an admin downloads it. Only the
// blank government form and a small font subset live in the repo
// (residence-form-assets.generated.ts); the 직인 comes from private storage.

import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { ISSUER, type Issuer } from "./issuer";

export type ResidenceFormLang = "en" | "zh";

type Point = readonly [x: number, top: number];

interface Layout {
  addr: Point;
  nat: Point;
  bizNo: Point;
  bizNoNote: Point;
  name: Point;
  phone: Point;
  relCheck: Point;
  relNote: Point;
  ownCheck: Point;
  typeCheck: Point;
  typeNote: Point;
  signName: Point;
  company: Point;
  /** Centre of the 직인. */
  stamp: Point;
  // Guest part (section 1) and dates; filled when issuing for a booking.
  gNat: Point;
  gArc: Point;
  gName: Point;
  gPhone: Point;
  /** Left edge of the 년 / 월 / 일 digits on the 제공일 and 작성일 lines. */
  startY: Point;
  startM: Point;
  startD: Point;
  issueY: Point;
  issueM: Point;
  issueD: Point;
}

/**
 * Positions in PDF points from the TOP-left of the A4 page, measured on
 * each source form (pdfplumber word boxes).
 */
const LAYOUTS: Record<ResidenceFormLang, Layout> = {
  en: {
    addr: [172, 203.5], nat: [172, 271], bizNo: [384, 266], bizNoNote: [384, 278],
    name: [172, 306], phone: [430, 306],
    relCheck: [366, 338], relNote: [433, 328], ownCheck: [181, 372],
    typeCheck: [325, 429], typeNote: [391, 425],
    signName: [268, 545], company: [268, 560], stamp: [366, 559],
    gNat: [172, 141], gArc: [392, 141], gName: [172, 183], gPhone: [430, 183],
    startY: [188, 460], startM: [272, 460], startD: [358, 460],
    issueY: [179, 523], issueM: [257, 523], issueD: [322, 523],
  },
  zh: {
    addr: [172, 211], nat: [172, 274], bizNo: [418, 269], bizNoNote: [418, 281],
    name: [172, 304], phone: [418, 304],
    relCheck: [357, 329], relNote: [412, 325], ownCheck: [181, 360],
    typeCheck: [325, 417.5], typeNote: [406, 414],
    signName: [290, 551], company: [290, 571], stamp: [397, 569],
    gNat: [172, 145], gArc: [392, 148], gName: [172, 180], gPhone: [418, 184],
    startY: [206, 451], startM: [278, 451], startD: [338, 451],
    issueY: [180, 523], issueM: [252, 523], issueD: [318, 523],
  },
};

const STAMP_SIZE = 26;

/**
 * Everything printed on the form. Fixed choices (현영, 2026-12-04):
 * relationship 기타(숙소 운영자), ownership 자가, residence type 기타(고시원),
 * and the 사업자등록번호 in the provider's 주민/외국인등록번호 box.
 * scripts/residence-forms/build-assets.py subsets the font from this file
 * and issuer.ts, so any new character here needs a re-run of that script.
 */
export function residenceFormText(issuer: Issuer = ISSUER, room = "") {
  const roomPart = room.trim() ? `  ${room.trim()}  ` : "          ";
  return {
    addr: `${issuer.addressKo}, ${issuer.businessNameKo} (${roomPart}호)`,
    nat: "대한민국",
    bizNo: issuer.registrationNumber,
    bizNoNote: "(사업자등록번호)",
    name: issuer.representativeKo,
    phone: issuer.phone,
    relNote: "숙소 운영자",
    typeNote: "고시원",
    signName: issuer.representativeKo,
    company: issuer.businessNameKo,
  };
}

/** The guest's part, filled when issuing for a specific booking. */
export interface ResidenceFormGuest {
  name: string;
  nationality: string;
  /** 외국인등록번호, only if the guest already has one. */
  alienRegistrationNumber: string;
  phone: string;
  room: string;
  /** YYYY-MM-DD: 거주/숙소 제공일 (check-in). */
  startDate: string;
  /** YYYY-MM-DD: the date the form is issued. */
  issueDate: string;
}

export class UnprintableCharactersError extends Error {
  constructor(readonly fields: string[]) {
    super(`unprintable characters in: ${fields.join(", ")}`);
  }
}

function splitDate(iso: string): [string, string, string] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? [m[1], String(Number(m[2])), String(Number(m[3]))] : null;
}

export async function fillResidenceForm(
  lang: ResidenceFormLang,
  assets: { form: Uint8Array; font: Uint8Array; stamp: Uint8Array | null },
  issuer: Issuer = ISSUER,
  guest: ResidenceFormGuest | null = null
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(assets.form);
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(assets.font, { subset: true });
  const page = pdf.getPages()[0];
  const height = page.getHeight();
  const layout = LAYOUTS[lang];
  const t = residenceFormText(issuer, guest?.room ?? "");

  // The font is a subset (Latin + our own Korean text), so guest values must
  // be typed in English letters and digits. Fail loudly rather than print
  // blanks into an immigration document.
  if (guest) {
    const supported = new Set(font.getCharacterSet());
    const bad = (Object.entries(guest) as [keyof ResidenceFormGuest, string][])
      .filter(([, value]) =>
        [...value].some((ch) => !supported.has(ch.codePointAt(0)!))
      )
      .map(([field]) => field);
    if (bad.length > 0) throw new UnprintableCharactersError(bad);
  }

  const text = (at: Point, value: string, size = 10) =>
    drawText(page, font, value, at[0], height - at[1], size);
  const check = (at: Point) => drawCheck(page, at[0], height - at[1]);

  text(layout.addr, t.addr);
  text(layout.nat, t.nat);
  text(layout.bizNo, t.bizNo);
  text(layout.bizNoNote, t.bizNoNote, 8);
  text(layout.name, t.name);
  text(layout.phone, t.phone);
  check(layout.relCheck);
  text(layout.relNote, t.relNote, 9);
  check(layout.ownCheck);
  check(layout.typeCheck);
  text(layout.typeNote, t.typeNote, 9);
  text(layout.signName, t.signName, 11);
  text(layout.company, t.company, 11);

  if (guest) {
    text(layout.gNat, guest.nationality.trim());
    text(layout.gArc, guest.alienRegistrationNumber.trim());
    text(layout.gName, guest.name.trim());
    text(layout.gPhone, guest.phone.trim());
    const start = splitDate(guest.startDate);
    if (start) {
      text(layout.startY, start[0], 11);
      text(layout.startM, start[1], 11);
      text(layout.startD, start[2], 11);
    }
    const issued = splitDate(guest.issueDate);
    if (issued) {
      text(layout.issueY, issued[0], 11);
      text(layout.issueM, issued[1], 11);
      text(layout.issueD, issued[2], 11);
    }
  }

  if (assets.stamp) {
    const image = await pdf.embedPng(assets.stamp);
    const [cx, top] = layout.stamp;
    page.drawImage(image, {
      x: cx - STAMP_SIZE / 2,
      y: height - top - STAMP_SIZE / 2,
      width: STAMP_SIZE,
      height: STAMP_SIZE,
    });
  }

  pdf.setTitle(`거주숙소제공확인서 - ${issuer.businessNameKo}`);
  return pdf.save();
}

function drawText(
  page: PDFPage,
  font: PDFFont,
  value: string,
  x: number,
  y: number,
  size: number
) {
  page.drawText(value, { x, y, size, font, color: rgb(0, 0, 0) });
}

function drawCheck(page: PDFPage, x: number, y: number) {
  const thickness = 1.4;
  const color = rgb(0, 0, 0);
  page.drawLine({ start: { x: x - 3.5, y }, end: { x: x - 1, y: y - 3 }, thickness, color });
  page.drawLine({ start: { x: x - 1, y: y - 3 }, end: { x: x + 4, y: y + 4 }, thickness, color });
}
