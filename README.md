# Sexual Health Kenya Store

Static storefront with Vercel serverless APIs for secure checkout, consultation invoices, and Calendly booking discovery.

## Environment Variables

Set these in Vercel before using live payments:

- `PAYSTACK_SECRET_KEY`: rotated secure-checkout secret key
- `PAYSTACK_CURRENCY`: defaults to `KES`
- `PAYSTACK_AMOUNT_MULTIPLIER`: defaults to `100`
- `CONSULTATION_FEE_KES`: defaults to `799`
- `SUPPORT_EMAIL`: `sexualhealthkenya@proton.me`
- `SITE_URL`: deployed site URL
- `CALENDLY_EVENT_URL`: preferred Calendly event link
- `CALENDLY_ACCESS_TOKEN`: optional rotated token for auto-discovering the first active event type

Do not commit live keys. Use `.env` locally and Vercel environment variables in production.
