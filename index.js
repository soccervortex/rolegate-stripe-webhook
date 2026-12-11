const express = require('express');
const Stripe = require('stripe');

const app = express();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_missing');
const DISCORD_API = 'https://discord.com/api/v10';

app.get('/', (req, res) => {
  res.type('text/plain').send('RoleGate Stripe webhook OK');
});

async function changeRole(method, meta) {
  const { discord_user_id: user, discord_guild_id: guild, discord_role_id: role } = meta || {};
  if (!user || !guild || !role) {
    console.log('Missing discord metadata, nothing to do');
    return false;
  }
  const url = `${DISCORD_API}/guilds/${guild}/members/${user}/roles/${role}`;
  try {
    const r = await fetch(url, {
      method,
      headers: { Authorization: 'Bot ' + process.env.DISCORD_BOT_TOKEN }
    });
    if (!r.ok) {
      console.error(`Discord ${method} failed: ${r.status} ${await r.text()}`);
      return false;
    }
    console.log(`Discord ${method} ok for user ${user} role ${role}`);
    return true;
  } catch (err) {
    console.error('Discord request error:', err.message);
    return false;
  }
}

function hasMeta(m) {
  return m && m.discord_user_id && m.discord_guild_id && m.discord_role_id;
}

async function metaFromCustomer(customerId) {
  if (!customerId) return null;
  const id = typeof customerId === 'string' ? customerId : customerId.id;
  try {
    const c = await stripe.customers.retrieve(id);
    return c && c.metadata;
  } catch (err) {
    console.error('Customer lookup failed:', err.message);
    return null;
  }
}

async function metaForInvoice(invoice) {
  if (hasMeta(invoice.subscription_details && invoice.subscription_details.metadata)) {
    return invoice.subscription_details.metadata;
  }
  if (hasMeta(invoice.metadata)) return invoice.metadata;
  const subId = invoice.subscription || (invoice.parent && invoice.parent.subscription_details && invoice.parent.subscription_details.subscription);
  if (subId) {
    try {
      const sub = await stripe.subscriptions.retrieve(typeof subId === 'string' ? subId : subId.id);
      if (hasMeta(sub.metadata)) return sub.metadata;
    } catch (err) {
      console.error('Subscription lookup failed:', err.message);
    }
  }
  return metaFromCustomer(invoice.customer);
}

async function metaForSubscription(sub) {
  if (hasMeta(sub.metadata)) return sub.metadata;
  return metaFromCustomer(sub.customer);
}

app.post('/stripe/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.headers['stripe-signature'],
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error('Signature verification failed:', err.message);
    return res.status(400).send('Webhook Error: invalid signature');
  }

  try {
    const obj = event.data.object;
    if (event.type === 'checkout.session.completed') {
      console.log(`Handling ${event.type} ${event.id}`);
      await changeRole('PUT', obj.metadata);
    } else if (event.type === 'invoice.payment_failed') {
      console.log(`Handling ${event.type} ${event.id}`);
      await changeRole('DELETE', await metaForInvoice(obj));
    } else if (event.type === 'customer.subscription.deleted') {
      console.log(`Handling ${event.type} ${event.id}`);
      await changeRole('DELETE', await metaForSubscription(obj));
    } else {
      console.log(`Ignoring ${event.type}`);
    }
  } catch (err) {
    console.error('Handler error:', err.message);
  }
  res.status(200).json({ received: true });
});

const port = process.env.PORT || 3000;
app.listen(port, '0.0.0.0', () => console.log(`Listening on 0.0.0.0:${port}`));
