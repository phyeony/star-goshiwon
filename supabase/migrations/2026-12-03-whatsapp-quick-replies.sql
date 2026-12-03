-- Quick replies the manager can add, edit, reorder and delete on
-- /admin/whatsapp/quick-replies (they used to be fixed in code).
-- In the text, {verification_link} becomes a fresh booking-verification link
-- for the chat's request when sent, and {site} the website address.
-- asks_men_only: sending it counts as asking the men-only question.

CREATE TABLE IF NOT EXISTS whatsapp_quick_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 40),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  asks_men_only boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE whatsapp_quick_replies ENABLE ROW LEVEL SECURITY;

-- The replies that were in code until now.
INSERT INTO whatsapp_quick_replies (label, body, asks_men_only, sort_order)
SELECT * FROM (VALUES
  ('인증 링크 보내기',
   E'To finish your booking request, please complete the booking verification on our website:\n{verification_link}\n\nIt takes about a minute.',
   false, 10),
  ('채팅 말고 링크로',
   E'Thanks! For your privacy, please don''t send documents or photos here in the chat. Please use our secure booking verification page instead:\n{verification_link}',
   false, 20),
  ('고시원 안내',
   E'A quick note: Star Goshiwon is a Korean goshiwon, which is different from a typical hotel or hostel. Rooms and bathrooms are compact, not luxurious. Please take a close look at how it works on our website: {site}/guides/what-is-a-goshiwon\n\nOnly residents may enter the building (no visitors), and because many residents study here, it must stay quiet at all times. We hope you choose carefully!',
   false, 30),
  ('남성 확인',
   'Just to check before anything else: Star Goshiwon is a men-only residence at the moment. Is the stay for a man?',
   true, 40),
  ('확인 후 답장',
   'Thanks for your message! We''ll check and get back to you soon.',
   false, 50)
) AS v(label, body, asks_men_only, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM whatsapp_quick_replies);
