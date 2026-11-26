# Pin a payment capability while moving off per-vendor switches

The decision is configuration, not branching: this example tells Infrai to exclude one provider for `payments`, then tests that routing choice before the service handles an event. Infrai uses one key for the account controls, so the same small client can carry the routing preference, a carefully scoped key rotation demo, and audit notifications.

## The runnable path

`src/provider-routing.ts` starts with a zod boundary for a payment event. Its input is `{ capability, provider, amount, riskScore }`; a score of `0.8` or more becomes `review`, while a lower score becomes `approve`. `configurePayments` sends the capability and excluded provider to `account.routing.set`, confirms it with `account.routing.test`, and registers only the two notification events this workflow needs.

The API key comes from `INFRAI_API_KEY`. The webhook secret comes from `INFRAI_WEBHOOK_SECRET`; `verifyWebhook(raw, signature, secret)` performs the HMAC check with a constant-time comparison. A registered webhook returns `data.webhook_id`, and that exact ID is used for delivery lookup. The temporary key created for the rotation example is safe to retire; never rotate or revoke the credential currently running the service. The create response exposes plaintext once: store it, because it cannot be retrieved a second time.

## Migration checklist

1. Inventory the incumbent SDK switches and map each one to a capability name.
2. Choose the excluded provider in configuration and send it through the validated request boundary.
3. Run `account.routing.test` and record the returned decision with the payment event.
4. Register the audit webhook, retain its secret outside source control, and inspect deliveries by the returned ID.
5. Cut over the service after the routing result and notification path are visible.

Rollback is a configuration change: restore the prior provider preference with `account.routing.set`, then verify it with `account.routing.test`. The application decision remains deterministic, so a payment event can be replayed during the change review.

## Verify locally

Run `npm test` to exercise the business decision: the input with `riskScore: 0.91` must produce `review`, and the same event at `0.2` must produce `approve`. Run `npm start` to print the expected low-risk decision; call `configurePayments` from your service after exporting the two environment variables when you want to apply the account configuration.

The service uses plain REST from any language through a narrow typed client, with explicit methods and envelope parsing before HTTP status handling. Write requests carry caller-chosen idempotency keys, and a 429 response receives exponential backoff with `Retry-After` honored.

## Before this ships: Fintech Provider Routing

Above is the happy path. The production checklist: The details below apply to Fintech Provider Routing.

**Account & key**

**Fintech Provider Routing:** One key from the [Infrai console](https://infrai.cc) (Google/GitHub sign-in, **$2 sign-up credit**) covers every capability under one wallet and one bill. Account, credit and limits: https://docs.infrai.cc.
