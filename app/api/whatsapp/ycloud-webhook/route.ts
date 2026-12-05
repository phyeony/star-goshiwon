import { NextRequest, NextResponse } from "next/server";
import { handleInboundEvents } from "@/lib/whatsapp/inbound";
import { parseYCloudWebhook, verifyYCloudSignature } from "@/lib/whatsapp/ycloud";

// YCloud's webhook for the real number (coexistence). Set it up in YCloud:
// Developers > Webhooks > Add endpoint, URL https://<site>/api/whatsapp/ycloud-webhook,
// events whatsapp.inbound_message.received and whatsapp.smb.message.echoes;
// put the endpoint's signing secret in YCLOUD_WEBHOOK_SECRET.
// One event per request; answers fast, the agent runs from the queue.
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const ok = await verifyYCloudSignature(
    raw,
    req.headers.get("ycloud-signature"),
    process.env.YCLOUD_WEBHOOK_SECRET ?? "",
  );
  if (!ok) return NextResponse.json({ error: "invalid_signature" }, { status: 401 });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }

  // The YCloud account may hold more than one number: keep ours only.
  const ours = (process.env.WHATSAPP_BUSINESS_NUMBER ?? "").replace(/\D/g, "");
  await handleInboundEvents(
    parseYCloudWebhook(body).filter((e) => !ours || !e.phoneNumberId || e.phoneNumberId === ours),
  );
  return NextResponse.json({ received: true });
}
