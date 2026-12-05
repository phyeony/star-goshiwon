import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { markRead, sendTemplate, sendText } from "./graph";
import { e164, parseYCloudWebhook, signYCloudBody, verifyYCloudSignature, type YCloudConfig } from "./ycloud";

const inbound = {
  id: "evt_1",
  type: "whatsapp.inbound_message.received",
  apiVersion: "v2",
  createTime: "2026-12-05T08:00:01.000Z",
  whatsappInboundMessage: {
    id: "yc_in_1",
    wamid: "wamid.IN1",
    wabaId: "WABA",
    from: "447700900123",
    to: "+821012345678",
    customerProfile: { name: "Alex" },
    sendTime: "2026-12-05T08:00:00.000Z",
    type: "text",
    text: { body: "Hi, price for January?" },
  },
};

const echo = {
  id: "evt_2",
  type: "whatsapp.smb.message.echoes",
  apiVersion: "v2",
  createTime: "2026-12-05T08:05:01.000Z",
  whatsappMessage: {
    id: "yc_out_1",
    wamid: "wamid.ECHO",
    from: "+821012345678",
    to: "+447700900123",
    type: "text",
    text: { body: "I'll check for you" },
    status: "sent",
    sendTime: "2026-12-05T08:05:00.000Z",
  },
};

describe("parseYCloudWebhook", () => {
  it("turns an inbound message into a guest message", () => {
    expect(parseYCloudWebhook(inbound)).toEqual([
      {
        kind: "guest_message",
        phoneNumberId: "821012345678",
        waPhone: "447700900123",
        profileName: "Alex",
        waMessageId: "wamid.IN1",
        sentAt: new Date("2026-12-05T08:00:00.000Z"),
        messageType: "text",
        body: "Hi, price for January?",
      },
    ]);
  });

  it("keeps media captions and the type; skips reactions", () => {
    const image = { ...inbound, whatsappInboundMessage: { ...inbound.whatsappInboundMessage, type: "image", text: undefined, image: { caption: "this room?", link: "https://x" } } };
    expect(parseYCloudWebhook(image)[0]).toMatchObject({ messageType: "image", body: "this room?" });
    const reaction = { ...inbound, whatsappInboundMessage: { ...inbound.whatsappInboundMessage, type: "reaction" } };
    expect(parseYCloudWebhook(reaction)).toEqual([]);
  });

  it("turns a message sent from the Business app into a manager echo to the guest", () => {
    expect(parseYCloudWebhook(echo)[0]).toMatchObject({
      kind: "manager_echo",
      waPhone: "447700900123",
      waMessageId: "wamid.ECHO",
      body: "I'll check for you",
      phoneNumberId: "821012345678",
    });
  });

  it("ignores other events and garbage", () => {
    expect(parseYCloudWebhook({ type: "whatsapp.message.updated", whatsappMessage: {} })).toEqual([]);
    expect(parseYCloudWebhook(null)).toEqual([]);
    expect(parseYCloudWebhook({ type: "whatsapp.inbound_message.received" })).toEqual([]);
  });
});

describe("YCloud signature", () => {
  const raw = JSON.stringify(inbound);
  const now = 1_764_921_600;

  it("matches Node's HMAC of `${t}.${body}`", async () => {
    const node = createHmac("sha256", "whsec_x").update(`${now}.${raw}`).digest("hex");
    expect(await signYCloudBody(raw, "whsec_x", now)).toBe(`t=${now},s=${node}`);
  });

  it("accepts a fresh, correct signature and rejects the rest", async () => {
    const good = await signYCloudBody(raw, "whsec_x", now);
    expect(await verifyYCloudSignature(raw, good, "whsec_x", now + 10)).toBe(true);
    expect(await verifyYCloudSignature(raw, good, "other", now)).toBe(false);
    expect(await verifyYCloudSignature(`${raw} `, good, "whsec_x", now)).toBe(false);
    expect(await verifyYCloudSignature(raw, good, "whsec_x", now + 3600)).toBe(false); // replayed later
    expect(await verifyYCloudSignature(raw, null, "whsec_x", now)).toBe(false);
    expect(await verifyYCloudSignature(raw, good, "", now)).toBe(false);
  });
});

describe("sending through YCloud", () => {
  const cfg = (fetchImpl: typeof fetch): YCloudConfig => ({ provider: "ycloud", apiKey: "K", from: "+82 10-1234-5678", fetchImpl, retryDelaysMs: [] });

  it("sends text from our number and returns the wamid", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ id: "yc1", wamid: "wamid.OUT", status: "sent" })));
    expect(await sendText(cfg(fetchImpl), "447700900123", "Hello")).toBe("wamid.OUT");
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.ycloud.com/v2/whatsapp/messages/sendDirectly");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("K");
    expect(JSON.parse(init.body as string)).toMatchObject({ from: "+821012345678", to: "+447700900123", type: "text", text: { body: "Hello" } });
  });

  it("sends templates with body parameters", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ id: "yc2", status: "accepted" })));
    expect(await sendTemplate(cfg(fetchImpl), "4477", { name: "t", language: "en", bodyParams: ["Alex"] })).toBe("yc2");
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string).template).toEqual({
      name: "t",
      language: { code: "en" },
      components: [{ type: "body", parameters: [{ type: "text", text: "Alex" }] }],
    });
  });

  it("throws when Meta refused the message or YCloud answered with an error", async () => {
    const failed = vi.fn(async () => new Response(JSON.stringify({ id: "yc3", status: "failed", errorCode: "131047", errorMessage: "window closed" })));
    await expect(sendText(cfg(failed), "1", "x")).rejects.toThrow(/131047/);
    const bad = vi.fn(async () => new Response("nope", { status: 401 }));
    await expect(sendText(cfg(bad), "1", "x")).rejects.toThrow(/HTTP 401/);
  });

  it("marks a guest message read by its wamid", async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 200 }));
    await markRead(cfg(fetchImpl), "wamid.IN1");
    expect((fetchImpl.mock.calls[0] as unknown as [string])[0]).toBe(
      "https://api.ycloud.com/v2/whatsapp/inboundMessages/wamid.IN1/markAsRead",
    );
  });

  it("formats numbers as E.164", () => {
    expect(e164("+82 10-1234 5678")).toBe("+821012345678");
    expect(e164("447700900123")).toBe("+447700900123");
  });
});
