import { NextRequest, NextResponse } from "next/server";
import {
  deleteStamp,
  getStamp,
  isPng,
  putStamp,
  STAMP_MAX_BYTES,
} from "@/lib/documents/stamp";
import { getAdminUserOrNull } from "@/lib/supabase-server";

// 1×1 transparent PNG: issued documents render without a broken image
// when no 직인 has been uploaded yet.
const EMPTY_PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
  ),
  (c) => c.charCodeAt(0)
);

const PRIVATE = { "Cache-Control": "private, no-store" };

/** The 직인 image, admin-only. */
export async function GET() {
  const admin = await getAdminUserOrNull();
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const stamp = await getStamp();
  return new NextResponse((stamp ?? EMPTY_PNG) as BodyInit, {
    headers: {
      ...PRIVATE,
      "Content-Type": "image/png",
      "X-Stamp-Present": stamp ? "1" : "0",
    },
  });
}

/** Upload or replace the 직인 (PNG, transparent background). */
export async function POST(req: NextRequest) {
  const admin = await getAdminUserOrNull();
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let file: FormDataEntryValue | null;
  try {
    file = (await req.formData()).get("file");
  } catch {
    return NextResponse.json({ error: "invalid_form" }, { status: 400 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "missing_file" }, { status: 400 });
  }
  if (file.size > STAMP_MAX_BYTES) {
    return NextResponse.json({ error: "too_large" }, { status: 400 });
  }
  const bytes = await file.arrayBuffer();
  if (!isPng(new Uint8Array(bytes))) {
    return NextResponse.json({ error: "not_png" }, { status: 400 });
  }

  await putStamp(bytes);
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const admin = await getAdminUserOrNull();
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  await deleteStamp();
  return NextResponse.json({ ok: true });
}
