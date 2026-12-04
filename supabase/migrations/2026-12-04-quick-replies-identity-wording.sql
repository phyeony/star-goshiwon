-- Quick replies say "identity verification" instead of "booking verification"
-- (owner's choice, 2026-12-04). Always "on our website"; never passport/ID
-- words on WhatsApp (lib/whatsapp-agent/guard.ts).
update whatsapp_quick_replies
set body = replace(body, 'booking verification', 'identity verification'),
    updated_at = now()
where body like '%booking verification%';
