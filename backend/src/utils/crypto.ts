import crypto from "crypto";

export function generateSigningSecret(): string {
  return `whsec_${crypto.randomBytes(24).toString("hex")}`;
}

export function signWebhookPayload(payload: string, secret: string, timestamp: number): string {
  const digest = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${payload}`)
    .digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

export function computeBackoffDelayMs(baseMs: number, attempt: number): number {
  const exp = baseMs * Math.pow(2, Math.max(0, attempt - 1));
  const jitter = Math.floor(Math.random() * Math.min(exp * 0.2, 2000));
  return Math.min(exp + jitter, 30 * 60 * 1000);
}

