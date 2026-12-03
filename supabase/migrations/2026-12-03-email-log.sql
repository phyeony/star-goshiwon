-- One row per email send attempt, so the admin can see when an email to a
-- guest (or to the manager) didn't go out. No email bodies: guest emails
-- carry verification and payment links.
CREATE TABLE IF NOT EXISTS email_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  booking_request_id uuid REFERENCES booking_requests(id) ON DELETE SET NULL,
  kind text NOT NULL,
  recipient text NOT NULL,
  subject text NOT NULL,
  status text NOT NULL CHECK (status IN ('sent', 'failed', 'not_configured')),
  error text
);

CREATE INDEX IF NOT EXISTS email_log_request_idx ON email_log (booking_request_id, created_at DESC);
CREATE INDEX IF NOT EXISTS email_log_failed_idx ON email_log (created_at DESC) WHERE status <> 'sent';

-- Service role only (the app's server code); no client access.
ALTER TABLE email_log ENABLE ROW LEVEL SECURITY;
