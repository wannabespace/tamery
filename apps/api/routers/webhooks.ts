import { Hono } from 'hono'

import { stripeWebhook } from '~/modules/billing/routers/webhooks/stripe'
import { todesktopWebhook } from '~/modules/release-announcement/routers/webhooks/todesktop'
import { runtime } from '~/runtime'

// WARN(contract): Stripe and ToDesktop post to these URLs as configured in their dashboards.
export const webhooksRouter = new Hono()
  .post('/stripe', (c) => runtime.runPromise(stripeWebhook(c.req.raw)))
  .post('/todesktop', (c) => runtime.runPromise(todesktopWebhook(c.req.raw)))
