import assert from "node:assert/strict";
import { chooseProvider, paymentEvent } from "./provider-routing.ts";

const payment = paymentEvent.parse({ capability: "payments", provider: "legacy-provider", amount: 42, riskScore: 0.91 });
assert.equal(chooseProvider(payment), "review");
assert.equal(chooseProvider({ ...payment, riskScore: 0.2 }), "approve");
console.log("provider decision test passed");
