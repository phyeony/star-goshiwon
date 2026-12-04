import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sendEmail } from "@/lib/email";
import { ISSUER } from "@/lib/documents/issuer";
import {
  fillResidenceForm,
  UnprintableCharactersError,
  type ResidenceFormGuest,
} from "@/lib/documents/residence-form";
import {
  BLANK_RESIDENCE_FORMS,
  RESIDENCE_FORM_FONT,
} from "@/lib/documents/residence-form-assets.generated";
import { getStamp } from "@/lib/documents/stamp";
import { createEmailSend, getBookingRequestById } from "@/lib/queries";
import { getAdminUserOrNull } from "@/lib/supabase-server";

const bodySchema = z.object({
  lang: z.enum(["en", "zh"]),
  send: z.boolean().default(false),
  guest: z.object({
    name: z.string().trim().max(120),
    nationality: z.string().trim().max(80).default(""),
    alienRegistrationNumber: z.string().trim().max(32).default(""),
    phone: z.string().trim().max(40).default(""),
    room: z.string().trim().max(40).default(""),
    issueDate: z.string().trim().max(10).default(""),
  }),
});

// ASCII on purpose: the SMTP client writes the name into the header raw.
const ATTACHMENT_NAMES = {
  en: "Confirmation_of_Residence_Star_Goshitel.pdf",
  zh: "Residence_Confirmation_CN_Star_Goshitel.pdf",
} as const;

const FIELD_LABELS: Record<keyof ResidenceFormGuest, string> = {
  name: "성명",
  nationality: "국적",
  alienRegistrationNumber: "외국인등록번호",
  phone: "연락처",
  room: "호실",
  startDate: "제공일",
  issueDate: "작성일",
};

const fromBase64 = (b64: string) =>
  Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

interface Context {
  params: Promise<{ id: string }>;
}

/**
 * HiKorea 거주/숙소제공 확인서 for one booking: our part, the guest's part
 * (typed by the admin, never stored) and the 직인, built in memory. Returns
 * the PDF, or with send=true emails it to the guest as an attachment.
 */
export async function POST(req: NextRequest, ctx: Context) {
  const admin = await getAdminUserOrNull();
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch {
    // No details: the body carries the guest's ARC number.
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const request = await getBookingRequestById(id);
  if (!request) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const guest: ResidenceFormGuest = {
    ...body.guest,
    startDate: request.check_in_date,
  };

  let pdf: Uint8Array;
  try {
    pdf = await fillResidenceForm(
      body.lang,
      {
        form: fromBase64(BLANK_RESIDENCE_FORMS[body.lang]),
        font: fromBase64(RESIDENCE_FORM_FONT),
        stamp: await getStamp(),
      },
      ISSUER,
      guest
    );
  } catch (err) {
    if (err instanceof UnprintableCharactersError) {
      return NextResponse.json(
        {
          error: "unprintable",
          fields: err.fields.map((f) => FIELD_LABELS[f as keyof ResidenceFormGuest] ?? f),
        },
        { status: 400 }
      );
    }
    throw err;
  }

  if (!body.send) {
    return new NextResponse(pdf as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${ATTACHMENT_NAMES[body.lang]}"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  if (!request.guest_email) {
    return NextResponse.json({ error: "no_email" }, { status: 400 });
  }

  const subject = "Confirmation of Residence/Accommodation — Star Goshiwon";
  const text = [
    `Hello ${request.guest_name},`,
    "",
    "Attached is your Confirmation of Residence/Accommodation (거주/숙소제공 확인서), signed and stamped by Star Goshiwon.",
    "Please print it and fill in anything still blank before you submit it to immigration.",
    "If immigration also asks for a copy of our business registration certificate or a receipt, just reply to this email.",
    "",
    "Star Goshiwon",
  ].join("\n");

  let sendError: string | null = null;
  try {
    await sendEmail(request.guest_email, subject, text, undefined, { kind: "document", requestId: request.id }, [
      { filename: ATTACHMENT_NAMES[body.lang], content: toBase64(pdf), mimeType: "application/pdf" },
    ]);
  } catch (err) {
    sendError = err instanceof Error ? err.message : "send_failed";
  }

  try {
    await createEmailSend({
      booking_request_id: request.id,
      kind: "document",
      template_slug: "document_residence",
      template_locale: body.lang,
      subject,
      body_text: `${text}\n\n[첨부: ${ATTACHMENT_NAMES[body.lang]}]`,
      body_html: "",
      sent_by_email: admin.email ?? "",
      sent_to_email: request.guest_email,
      send_status: sendError ? "failed" : "sent",
      send_error: sendError ?? "",
    });
  } catch (err) {
    console.error("residence-form audit insert failed:", err);
  }

  return sendError
    ? NextResponse.json({ error: "send_failed" }, { status: 500 })
    : NextResponse.json({ ok: true });
}
