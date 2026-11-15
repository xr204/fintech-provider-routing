import { createHmac, timingSafeEqual } from "node:crypto";

type Envelope<T> = { ok: boolean; data?: T; error?: { code?: string; message?: string }; metadata?: unknown };

export class InfraiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; }
}

export class InfraiAccount {
  // Canonical capability: account.routing.set
  private key: string;
  private baseUrl = "https://api.infrai.cc";
  constructor(key: string) { this.key = key; }

  async request<T>(method: string, path: string, body?: Record<string, unknown>): Promise<T> {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
      });
      const env = await response.json() as Envelope<T>;
      if (!env.ok) throw new InfraiError(env.error?.code ?? "REQUEST_REJECTED", env.error?.message ?? "Request rejected", response.status);
      if (response.status !== 429) return env.data as T;
      const retryAfter = Number(response.headers.get("Retry-After") ?? "0");
      await new Promise((resolve) => setTimeout(resolve, Math.max(retryAfter * 1000, 2 ** attempt * 250)));
    }
    throw new Error("Retry budget exhausted");
  }

  setRouting(input: { capability: string; exclude?: string }) { return this.request("PUT", "/v1/account/routing/set", input); }
  testRouting(input: { capability: string }) { return this.request("POST", "/v1/account/routing/test", input); }
  createKey(input: { project_id?: string; name?: string; scopes?: string[]; idempotency_key?: string }) { return this.request<{ key: string }>("POST", "/v1/account/keys/create", input); }
  rotateKey(id: string, input: { grace_hours: number; idempotency_key: string }) { return this.request("POST", `/v1/account/keys/rotate/${id}`, input); }
  revokeKey(id: string) { return this.request("DELETE", `/v1/account/keys/revoke/${id}`); }
  registerWebhook(input: { url: string; events: string[]; description?: string; secret?: string; retry_policy?: unknown; headers?: unknown }) { return this.request<{ webhook_id: string }>("POST", "/v1/account/webhooks/register", input); }
  deliveries(id: string) { return this.request("GET", `/v1/account/webhooks/deliveries/${id}`); }
  deleteWebhook(id: string) { return this.request("DELETE", `/v1/account/webhooks/delete/${id}`); }
}

export function verifyWebhook(raw: string, signature: string, secret: string): boolean {
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  const a = Buffer.from(expected); const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
