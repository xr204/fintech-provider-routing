import { z } from "zod";
import { InfraiAccount } from "./infrai-account.ts";

export const paymentEvent = z.object({ capability: z.string().min(1), provider: z.string().min(1), amount: z.number().positive(), riskScore: z.number().min(0).max(1) });
export type PaymentEvent = z.infer<typeof paymentEvent>;

export function chooseProvider(event: PaymentEvent): "approve" | "review" {
  return event.riskScore >= 0.8 ? "review" : "approve";
}

export async function configurePayments(event: PaymentEvent): Promise<void> {
  const parsed = paymentEvent.parse(event);
  const key = process.env.INFRAI_API_KEY;
  if (!key) throw new Error("Set INFRAI_API_KEY before running this example");
  const infrai = new InfraiAccount(key);
  await infrai.setRouting({ capability: parsed.capability, exclude: parsed.provider });
  await infrai.testRouting({ capability: parsed.capability });
  const temporary = await infrai.createKey({ name: "routing-rotation-demo", idempotency_key: "routing-rotation-demo-1" });
  await infrai.rotateKey(temporary.key, { grace_hours: 24, idempotency_key: "routing-rotation-demo-2" });
  await infrai.revokeKey(temporary.key);
  const registered = await infrai.registerWebhook({ url: "https://example.test/fintech-events", events: ["topup.succeeded", "topup.failed"], secret: process.env.INFRAI_WEBHOOK_SECRET });
  if (!registered.webhook_id) throw new Error("Webhook registration did not return webhook_id");
  try {
    await infrai.deliveries(registered.webhook_id);
  } finally {
    await infrai.deleteWebhook(registered.webhook_id);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const event = paymentEvent.parse({ capability: "payments", provider: "incumbent-provider", amount: 125, riskScore: 0.12 });
  await configurePayments(event);
  console.log({ decision: chooseProvider(event), capability: event.capability, excluded: event.provider });
}
