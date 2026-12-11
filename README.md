# rolegate-stripe-webhook

A small Express app that receives Stripe webhooks for the RoleGate Discord bot and gives or removes Discord roles.

## Routes

- GET / returns `RoleGate Stripe webhook OK`
- POST /stripe/webhook receives Stripe events (signature verified)

## Events

- checkout.session.completed: adds the role
- invoice.payment_failed: removes the role
- customer.subscription.deleted: removes the role
- Everything else is ignored with a 200 response

## Environment variables (set these on StrataHost)

- STRIPE_SECRET_KEY: your Stripe secret key
- STRIPE_WEBHOOK_SECRET: the signing secret of the webhook endpoint (starts with whsec_)
- DISCORD_BOT_TOKEN: the token of the RoleGate bot
- PORT: the port the app listens on (default 3000)

Never commit these values.

## Metadata contract

When the bot creates a Stripe Checkout Session it must set these metadata keys:

- discord_user_id
- discord_guild_id
- discord_role_id

It must also set `subscription_data.metadata` with the same three values, so that invoice and subscription events carry them. As a fallback the app also checks the Stripe customer metadata.

## Deploy

Use a public Git repo as a Web app on StrataHost. Start command: `npm start`. Node 18 or newer. In Stripe, point a webhook endpoint to `https://YOUR-HOST/stripe/webhook` with the three events above.

The bot needs the Manage Roles permission, and its highest role must be above the role it assigns.
