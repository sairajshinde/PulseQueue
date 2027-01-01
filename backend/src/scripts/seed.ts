import bcrypt from "bcrypt";
import { closeDB, connectDB } from "../config/db";
import { logger } from "../config/logger";
import { DeliveryAttemptModel } from "../models/delivery-attempt.model";
import { JobModel, type JobStatus } from "../models/job.model";
import { QueueModel } from "../models/queue.model";
import { UserModel } from "../models/user.model";
import { WebhookEndpointModel } from "../models/webhook-endpoint.model";
import { generateSigningSecret, signWebhookPayload } from "../utils/crypto";

const SEED_USERS = [
  { name: "Sairaj Shinde", email: "admin@pulsequeue.io", password: "Password123!", role: "admin" as const, team: "Core Platform" },
  { name: "Maya Patel", email: "operator@pulsequeue.io", password: "Password123!", role: "operator" as const, team: "Site Reliability" },
  { name: "Liam Brooks", email: "viewer@pulsequeue.io", password: "Password123!", role: "viewer" as const, team: "Product Ops" },
];

const SEED_QUEUES = [
  { name: "emails", description: "Transactional onboarding, password reset, and receipt mailers", concurrency: 12, maxRetries: 3, backoffMs: 4000, rateLimitPerSec: 80 },
  { name: "webhooks", description: "Outbound HMAC-signed partner event delivery", concurrency: 8, maxRetries: 5, backoffMs: 5000, rateLimitPerSec: 60 },
  { name: "invoices", description: "PDF billing generation and tax reconciliation jobs", concurrency: 4, maxRetries: 3, backoffMs: 10000, rateLimitPerSec: 20 },
  { name: "exports", description: "Async CSV/Parquet analytics export pipelines", concurrency: 3, maxRetries: 2, backoffMs: 15000, rateLimitPerSec: 10 },
];

const SEED_WEBHOOKS = [
  { name: "Billing Service Hook", url: "https://httpbin.org/post", events: ["job.completed", "job.dlq"], isActive: true },
  { name: "Slack Incident Relay", url: "https://httpbin.org/status/200", events: ["job.dlq"], isActive: true },
  { name: "Legacy Warehouse Sync", url: "https://httpbin.org/status/503", events: ["job.completed"], isActive: false },
];

async function seed() {
  await connectDB();

  for (const u of SEED_USERS) {
    const existing = await UserModel.findOne({ email: u.email });
    if (!existing) {
      await UserModel.create({
        name: u.name,
        email: u.email,
        passwordHash: await bcrypt.hash(u.password, 12),
        role: u.role,
        team: u.team,
      });
    }
  }
  logger.info("Users seeded (idempotent)");

  const queueMap = new Map<string, typeof SEED_QUEUES[number] & { _id: unknown }>();
  for (const q of SEED_QUEUES) {
    const doc = await QueueModel.findOneAndUpdate(
      { name: q.name },
      { $setOnInsert: q },
      { upsert: true, new: true }
    );
    queueMap.set(q.name, { ...q, _id: doc._id });
  }
  logger.info({ count: queueMap.size }, "Queues seeded (idempotent)");

  const webhookDocs = [];
  for (const w of SEED_WEBHOOKS) {
    const doc = await WebhookEndpointModel.findOneAndUpdate(
      { name: w.name },
      { $setOnInsert: { ...w, secret: generateSigningSecret() } },
      { upsert: true, new: true }
    );
    webhookDocs.push(doc);
  }
  logger.info({ count: webhookDocs.length }, "Webhooks seeded (idempotent)");

  // Seed 32 realistic jobs idempotently using stable idempotencyKey values
  const jobSpecs: Array<{
    key: string;
    queue: string;
    name: string;
    status: JobStatus;
    hoursAgo: number;
    attempts: number;
    durationMs: number | null;
    error: string | null;
    payload: Record<string, unknown>;
  }> = [
    { key: "seed-job-01", queue: "emails", name: "send-welcome-email", status: "completed", hoursAgo: 22, attempts: 1, durationMs: 142, error: null, payload: { to: "alex@acme.dev", template: "welcome-v2" } },
    { key: "seed-job-02", queue: "emails", name: "send-invoice-receipt", status: "completed", hoursAgo: 20, attempts: 1, durationMs: 185, error: null, payload: { invoiceId: "INV-2091", to: "billing@northwind.io" } },
    { key: "seed-job-03", queue: "webhooks", name: "order.created", status: "completed", hoursAgo: 19, attempts: 1, durationMs: 268, error: null, payload: { orderId: "ORD-4402", amount: 1290 } },
    { key: "seed-job-04", queue: "invoices", name: "render-pdf-invoice", status: "completed", hoursAgo: 18, attempts: 1, durationMs: 840, error: null, payload: { invoiceId: "INV-2092", currency: "USD" } },
    { key: "seed-job-05", queue: "webhooks", name: "subscription.renewed", status: "dlq", hoursAgo: 17, attempts: 5, durationMs: 5012, error: "Upstream endpoint returned HTTP 503 Service Unavailable", payload: { customerId: "cus_9182", plan: "enterprise" } },
    { key: "seed-job-06", queue: "exports", name: "export-monthly-ledger", status: "completed", hoursAgo: 16, attempts: 1, durationMs: 2140, error: null, payload: { format: "csv", month: "2026-12" } },
    { key: "seed-job-07", queue: "emails", name: "send-password-reset", status: "completed", hoursAgo: 15, attempts: 1, durationMs: 118, error: null, payload: { to: "ops@globex.io" } },
    { key: "seed-job-08", queue: "invoices", name: "sync-tax-report", status: "dlq", hoursAgo: 14, attempts: 4, durationMs: 3290, error: "Connection reset by remote tax gateway", payload: { region: "EU-WEST", quarter: "Q4" } },
    { key: "seed-job-09", queue: "webhooks", name: "payout.settled", status: "completed", hoursAgo: 13, attempts: 2, durationMs: 410, error: null, payload: { payoutId: "po_7781", net: 8450 } },
    { key: "seed-job-10", queue: "emails", name: "send-digest-summary", status: "completed", hoursAgo: 12, attempts: 1, durationMs: 204, error: null, payload: { recipients: 38 } },
    { key: "seed-job-11", queue: "exports", name: "export-audit-trail", status: "completed", hoursAgo: 11, attempts: 1, durationMs: 1680, error: null, payload: { days: 30, format: "parquet" } },
    { key: "seed-job-12", queue: "webhooks", name: "shipment.dispatched", status: "completed", hoursAgo: 10, attempts: 1, durationMs: 312, error: null, payload: { tracking: "TRK-99018" } },
    { key: "seed-job-13", queue: "emails", name: "send-seat-invitation", status: "completed", hoursAgo: 9, attempts: 1, durationMs: 155, error: null, payload: { invitedBy: "admin@pulsequeue.io" } },
    { key: "seed-job-14", queue: "invoices", name: "render-credit-note", status: "completed", hoursAgo: 8, attempts: 1, durationMs: 710, error: null, payload: { creditNoteId: "CN-402" } },
    { key: "seed-job-15", queue: "webhooks", name: "user.role.updated", status: "failed", hoursAgo: 7, attempts: 2, durationMs: 1920, error: "Socket timeout after 1500ms", payload: { userId: "usr_502", role: "admin" } },
    { key: "seed-job-16", queue: "exports", name: "export-sku-snapshot", status: "dlq", hoursAgo: 6, attempts: 3, durationMs: 4120, error: "Object storage bucket returned 403 AccessDenied", payload: { bucket: "pq-exports-prod" } },
    { key: "seed-job-17", queue: "emails", name: "send-dunning-notice", status: "completed", hoursAgo: 5, attempts: 1, durationMs: 162, error: null, payload: { attempt: 2, amountDue: 499 } },
    { key: "seed-job-18", queue: "webhooks", name: "payment.captured", status: "completed", hoursAgo: 4, attempts: 1, durationMs: 245, error: null, payload: { paymentId: "pay_2219", currency: "USD" } },
    { key: "seed-job-19", queue: "invoices", name: "batch-generate-statements", status: "completed", hoursAgo: 3, attempts: 1, durationMs: 1120, error: null, payload: { accounts: 24 } },
    { key: "seed-job-20", queue: "emails", name: "send-security-alert", status: "completed", hoursAgo: 2, attempts: 1, durationMs: 96, error: null, payload: { event: "new_login_ip" } },
    { key: "seed-job-21", queue: "webhooks", name: "inventory.threshold.low", status: "completed", hoursAgo: 1, attempts: 1, durationMs: 220, error: null, payload: { sku: "DF-VALVE-204", qty: 12 } },
    { key: "seed-job-22", queue: "emails", name: "send-api-key-rotated", status: "completed", hoursAgo: 1, attempts: 1, durationMs: 134, error: null, payload: { keyPrefix: "pq_live_" } },
    { key: "seed-job-23", queue: "exports", name: "export-revenue-cohort", status: "completed", hoursAgo: 0.5, attempts: 1, durationMs: 1890, error: null, payload: { quarter: "Q1" } },
    { key: "seed-job-24", queue: "webhooks", name: "webhook.retry-demo", status: "delayed", hoursAgo: 0.2, attempts: 1, durationMs: 420, error: "Temporary 429 rate limit", payload: { simulateFailure: true, target: "partner-crm" } },
  ];

  let createdCount = 0;
  const primaryHook = webhookDocs[0];
  for (const spec of jobSpecs) {
    const exists = await JobModel.findOne({ idempotencyKey: spec.key });
    if (exists) continue;
    const queue = queueMap.get(spec.queue)!;
    const createdAt = new Date(Date.now() - spec.hoursAgo * 3600 * 1000);
    const job = await JobModel.create({
      queueId: queue._id,
      queueName: spec.queue,
      name: spec.name,
      payload: spec.payload,
      status: spec.status,
      priority: spec.status === "dlq" ? 8 : 5,
      attempts: spec.attempts,
      maxAttempts: Math.max(spec.attempts, queue.maxRetries + 1),
      backoffMs: queue.backoffMs,
      idempotencyKey: spec.key,
      scheduledFor: spec.status === "delayed" ? new Date(Date.now() + 15 * 60 * 1000) : createdAt,
      completedAt: spec.status === "completed" ? createdAt : null,
      failedAt: spec.status === "dlq" || spec.status === "failed" ? createdAt : null,
      durationMs: spec.durationMs,
      result: spec.status === "completed" ? { processedBy: "worker-1", ok: true } : null,
      lastError: spec.error,
      createdBy: "seed@pulsequeue.io",
      createdAt,
      updatedAt: createdAt,
    });

    if (primaryHook) {
      const ts = Math.floor(createdAt.getTime() / 1000);
      await DeliveryAttemptModel.create({
        jobId: job._id,
        webhookId: primaryHook._id,
        event: spec.status === "dlq" ? "job.dlq" : "job.completed",
        attemptNumber: spec.attempts,
        requestUrl: primaryHook.url,
        signatureHeader: signWebhookPayload(JSON.stringify(spec.payload), primaryHook.secret, ts),
        statusCode: spec.status === "dlq" ? 503 : spec.status === "failed" ? 504 : 200,
        latencyMs: spec.durationMs ?? 150,
        success: spec.status === "completed",
        responseBody: spec.status === "completed" ? '{"received":true}' : null,
        error: spec.error,
      });
    }
    createdCount += 1;
  }

  logger.info({ createdCount, totalSpecs: jobSpecs.length }, "Jobs seeded (idempotent)");
  await closeDB();
}

seed()
  .then(() => {
    logger.info("PulseQueue seed completed");
    process.exit(0);
  })
  .catch((err) => {
    logger.fatal({ err }, "PulseQueue seed failed");
    process.exit(1);
  });

