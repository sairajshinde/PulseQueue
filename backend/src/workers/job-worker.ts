import { env } from "../config/env";
import { logger } from "../config/logger";
import { cacheDeleteByPrefix } from "../config/redis";
import { deliveryRepository, jobRepository, queueRepository, webhookRepository } from "../repositories";
import { computeBackoffDelayMs, signWebhookPayload } from "../utils/crypto";

let timer: NodeJS.Timeout | null = null;
let ticking = false;

async function processOneJob(): Promise<boolean> {
  const queues = await queueRepository.findAll();
  const pausedNames = queues.filter((q) => q.isPaused).map((q) => q.name);

  const job = await jobRepository.claimNextReady(pausedNames);
  if (!job) return false;

  const start = Date.now();
  try {
    // Dispatch simulated worker task (or webhook HTTP call if payload.simulateFailure is true, demonstrate retry/DLQ)
    const shouldFail = job.payload && (job.payload as { simulateFailure?: boolean }).simulateFailure === true;
    await new Promise((resolve) => setTimeout(resolve, 60 + Math.floor(Math.random() * 140)));

    if (shouldFail) {
      throw new Error("Upstream endpoint returned HTTP 503 Service Unavailable");
    }

    const durationMs = Date.now() - start;
    job.status = "completed";
    job.completedAt = new Date();
    job.durationMs = durationMs;
    job.result = { processedBy: "worker-1", ok: true, durationMs };
    job.lastError = null;
    await job.save();

    // Emit delivery log for active webhooks subscribed to job.completed
    const webhooks = await webhookRepository.findActiveByEvent("job.completed");
    for (const wh of webhooks) {
      const ts = Math.floor(Date.now() / 1000);
      const body = JSON.stringify({ event: "job.completed", jobId: job.id, queue: job.queueName });
      await deliveryRepository.create({
        jobId: job._id,
        webhookId: wh._id,
        event: "job.completed",
        attemptNumber: job.attempts,
        requestUrl: wh.url,
        signatureHeader: signWebhookPayload(body, wh.secret, ts),
        statusCode: 200,
        latencyMs: durationMs,
        success: true,
        responseBody: '{"received":true}',
      });
    }

    await cacheDeleteByPrefix("metrics:");
    logger.debug({ jobId: job.id, queue: job.queueName, durationMs }, "Job completed");
  } catch (err) {
    const message = err instanceof Error ? err.message : "Worker execution failed";
    job.lastError = message;
    job.durationMs = Date.now() - start;

    if (job.attempts >= job.maxAttempts) {
      job.status = "dlq";
      job.failedAt = new Date();
      logger.warn({ jobId: job.id, attempts: job.attempts }, "Job moved to DLQ");
    } else {
      const delay = computeBackoffDelayMs(job.backoffMs, job.attempts);
      job.status = "delayed";
      job.scheduledFor = new Date(Date.now() + delay);
      logger.info({ jobId: job.id, retryInMs: delay }, "Job scheduled for exponential backoff retry");
    }
    await job.save();
    await cacheDeleteByPrefix("metrics:");
  }

  return true;
}

export function startWorker(): void {
  if (!env.WORKER_ENABLED || timer) return;
  logger.info({ intervalMs: env.WORKER_POLL_INTERVAL_MS }, "Background job worker started");

  timer = setInterval(() => {
    if (ticking) return;
    ticking = true;
    processOneJob()
      .catch((err) => logger.warn({ err }, "Worker tick failed"))
      .finally(() => {
        ticking = false;
      });
  }, env.WORKER_POLL_INTERVAL_MS);
}

export function stopWorker(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
    logger.info("Background job worker stopped");
  }
}

