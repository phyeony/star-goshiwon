import { NextRequest, NextResponse } from "next/server";
import { parseWebhook } from "@/lib/whatsapp/payload";
import { handleInboundEvents } from "@/lib/whatsapp/inbound";
import { verifyMetaSignature } from "@/lib/whatsapp/signature";

// Meta's webhook for the WhatsApp number (plan/whatsapp-agent.md §2.2).
// Saves each message and queues the agent; answers Meta within a second.

// Meta's one-time check when the webhook URL is registered.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === token) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new NextResponse("forbidden", { status: 403 });
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const ok = await verifyMetaSignature(
    raw,
    req.headers.get("x-hub-signature-256"),
    process.env.WHATSAPP_APP_SECRET ?? "",
  );
  if (!ok) return NextResponse.json({ error: "invalid_signature" }, { status: 401 });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }

  // The app may be subscribed to more than one number.
  const ourNumber = process.env.WHATSAPP_PHONE_NUMBER_ID;
  await handleInboundEvents(
    parseWebhook(body).filter((e) => !ourNumber || !e.phoneNumberId || e.phoneNumberId === ourNumber),
  );

  return NextResponse.json({ received: true });
}
