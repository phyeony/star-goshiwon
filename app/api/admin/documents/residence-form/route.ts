import { NextRequest, NextResponse } from "next/server";
import { fillResidenceForm } from "@/lib/documents/residence-form";
import {
  BLANK_RESIDENCE_FORMS,
  RESIDENCE_FORM_FONT,
} from "@/lib/documents/residence-form-assets.generated";
import { getStamp } from "@/lib/documents/stamp";
import { getAdminUserOrNull } from "@/lib/supabase-server";

const FILE_NAMES = {
  en: "거주숙소제공확인서_영문병기_스타고시텔.pdf",
  zh: "거주숙소제공확인서_중문병기_스타고시텔.pdf",
} as const;

function fromBase64(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
}

/**
 * HiKorea's official 거주/숙소제공 확인서 with our details and the 직인,
 * built in memory for this download only (nothing filled is stored).
 * Admin-only.
 */
export async function GET(req: NextRequest) {
  const admin = await getAdminUserOrNull();
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const lang = req.nextUrl.searchParams.get("lang") === "en" ? "en" : "zh";
  const bytes = await fillResidenceForm(lang, {
    form: fromBase64(BLANK_RESIDENCE_FORMS[lang]),
    font: fromBase64(RESIDENCE_FORM_FONT),
    stamp: await getStamp(),
  });

  return new NextResponse(bytes as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(FILE_NAMES[lang])}`,
      "Cache-Control": "private, no-store",
    },
  });
}
