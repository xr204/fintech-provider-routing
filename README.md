# Pin a payment capability while moving off per-vendor switches

This is a configuration decision, not application branching: the example shows how to tell Infrai to exclude one provider for `payments`, then verify that routing choice before the service processes an event. Infrai gives you one key for the account controls, so the same small client can hold the routing preference, a narrowly scoped key rotation example, and the audit notifications without dragging vendor-specific switches through the codebase.

## The runnable path

`src/provider-routing.ts` opens with a zod boundary around a payment event. The input is `{ capability, provider, amount, riskScore }`; a score of `0.8` or higher becomes `review`, and anything lower becomes `approve`. `configurePayments` sends the capability and excluded provider to `account.routing.set`, verifies the result with `account.routing.test`, and registers only the two notification events this flow actually needs.

The API key is read from `INFRAI_API_KEY`. The webhook secret is read from `INFRAI_WEBHOOK_SECRET`; `verifyWebhook(raw, signature, secret)` does the HMAC verification with a constant-time comparison. When webhook registration succeeds it returns `data.webhook_id`, and that exact ID is what you use to inspect deliveries later. The temporary key created for the rotation example is meant to be retired; do not rotate or revoke the credential that is currently serving production traffic. The create response shows the plaintext exactly once, so store it then, because there is no second read.

## Migration checklist

1. Inventory the existing SDK switches and map each one to a capability name.
2. Pick the excluded provider in configuration and pass it through the validated request boundary.
3. Run `account.routing.test` and persist the returned decision alongside the payment event.
4. Register the audit webhook, keep its secret out of source control, and inspect deliveries by the returned ID.
5. Cut over after you can see both the routing result and the notification path behaving as expected.

Rollback is also configuration: restore the previous provider preference with `account.routing.set`, then confirm it with `account.routing.test`. The application decision stays deterministic, which matters during change review because you can replay the same payment event and get a result you can reason about.

## Verify locally

Run `npm test` to exercise the business decision: the input with `riskScore: 0.91` must produce `review`, and the same event at `0.2` must produce `approve`. Run `npm start` to print the expected low-risk decision; call `configurePayments` from your service after exporting the two environment variables when you want to apply the account configuration.

The service is plain REST from any language through a narrow typed client, with explicit methods and envelope parsing before HTTP status handling. That operationally matters because you are not buying into an SDK stack just to hit one endpoint. Write requests carry caller-selected idempotency keys, and a 429 gets exponential backoff with `Retry-After` honored.

## Before this ships: Fintech Provider Routing

The section above is the happy path. Before production, work through the checklist below. The details here apply to Fintech Provider Routing.

**Account & key**

**Fintech Provider Routing:** One key from the [Infrai console](https://infrai.cc) (Google/GitHub sign-in, **$2 sign-up credit**) covers every capability under one wallet and one bill. Account, credit and limits: https://docs.infrai.cc.