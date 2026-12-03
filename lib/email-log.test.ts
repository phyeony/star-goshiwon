import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const inserted: Record<string, unknown>[] = [];
vi.mock("./supabase", () => ({
  getSupabaseServiceClient: () => ({
    from: (table: string) => ({
      insert: async (row: Record<string, unknown>) => {
        inserted.push({ table, ...row });
        return { error: null };
      },
    }),
  }),
}));

import { sendEmail } from "./email";

describe("email log", () => {
  const env = { ...process.env };
  beforeEach(() => {
    inserted.length = 0;
    process.env.SUPABASE_URL = "http://db.test";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "k";
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PASS;
    delete process.env.E2E_TEST_MODE;
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    process.env = { ...env };
    vi.restoreAllMocks();
  });

  it("records an automatic email that couldn't go out, without the body", async () => {
    await sendEmail("guest@example.com", "Hello", "secret link body", "<p>secret</p>", {
      kind: "booking_received",
      requestId: "req-1",
    });
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({
      table: "email_log",
      booking_request_id: "req-1",
      kind: "booking_received",
      status: "not_configured",
    });
    expect(JSON.stringify(inserted[0])).not.toContain("secret");
  });

  it("doesn't log emails sent without meta (manual sends live in email_sends)", async () => {
    await sendEmail("guest@example.com", "Hello", "body");
    expect(inserted).toHaveLength(0);
  });
});
