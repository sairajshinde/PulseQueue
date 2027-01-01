import { cacheDeleteByPrefix, cacheGet, cacheSet } from "../config/redis";
import { logger } from "../config/logger";
import { JobModel, type JobStatus } from "../models/job.model";
import {
  deliveryRepository,
  jobRepository,
  queueRepository,
  webhookRepository,
} from "../repositories";
import { AppError } from "../utils/app-error";
import { generateSigningSecret, signWebhookPayload } from "../utils/crypto";

export const queueService = {
  async listWithCounts() {
    const [queues, counts] = await Promise.all([
      queueRepository.findAll(),
      jobRepository.getQueueCounts(),
    ]);

    const statsByQueue = new Map<string, Record<JobStatus, number>>();
    for (const row of counts) {
      const qName = row._id.queueName;
      if (!statsByQueue.has(qName)) {
        statsByQueue.set(qName, {
          queued: 0,
          active: 0,
          delayed: 0,
          completed: 0,
          failed: 0,
          dlq: 0,
        });
      }
      statsByQueue.get(qName)![row._id.status] = row.count;
    }

    return queues.map((q) => ({
      ...q.toObject(),
      id: q.id as string,
      counts: statsByQueue.get(q.name) ?? {
        queued: 0,
        active: 0,
        delayed: 0,
        completed: 0,
        failed: 0,
        dlq: 0,
      },
    }));
  },

  async create(input: Record<string, unknown>) {
    const created = await queueRepository.create(input);
    await cacheDeleteByPrefix("metrics:");
    return { ...created.toObject(), id: created.id as string };
  },

  async update(id: string, input: Record<string, unknown>) {
    const updated = await queueRepository.updateById(id, input);
    if (!updated) throw AppError.notFound("Queue not found");
    await cacheDeleteByPrefix("metrics:");
    return { ...updated.toObject(), id: updated.id as string };
  },

  async remove(id: string) {
    const queue = await queueRepository.findById(id);
    if (!queue) throw AppError.notFound("Queue not found");
    await JobModel.deleteMany({ queueId: queue._id });
    await queueRepository.deleteById(id);
    await cacheDeleteByPrefix("metrics:");
  },
};

export const jobService = {
  async list(query: {
    page: number;
    limit: number;
    queueName?: string;
    status?: JobStatus;
    search?: string;
  }) {
    const { items, total } = await jobRepository.findPaginated(query);
    return {
      items: items.map((j) => ({ ...j.toObject(), id: j.id as string })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  },

  async getById(id: string) {
    const job = await jobRepository.findById(id);
    if (!job) throw AppError.notFound("Job not found");
    const attempts = await deliveryRepository.findByJobId(job._id);
    return {
      ...job.toObject(),
      id: job.id as string,
      deliveryAttempts: attempts.map((a) => ({ ...a.toObject(), id: a.id as string })),
    };
  },

  async enqueue(
    input: {
      queueName: string;
      name: string;
      payload: Record<string, unknown>;
      priority: number;
      delayMs: number;
      maxAttempts?: number;
      idempotencyKey?: string | null;
    },
    actorEmail: string
  ) {
    if (input.idempotencyKey) {
      const existing = await jobRepository.findByIdempotencyKey(input.idempotencyKey);
      if (existing) {
        return {
          deduplicated: true,
          job: { ...existing.toObject(), id: existing.id as string },
        };
      }
    }

    const queue = await queueRepository.findByName(input.queueName);
    if (!queue) throw AppError.notFound(`Queue "${input.queueName}" does not exist`);

    const scheduledFor = new Date(Date.now() + input.delayMs);
    const job = await jobRepository.create({
      queueId: queue._id,
      queueName: queue.name,
      name: input.name,
      payload: input.payload,
      status: input.delayMs > 0 ? "delayed" : "queued",
      priority: input.priority,
      maxAttempts: input.maxAttempts ?? queue.maxRetries + 1,
      backoffMs: queue.backoffMs,
      idempotencyKey: input.idempotencyKey || null,
      scheduledFor,
      createdBy: actorEmail,
    });

    await cacheDeleteByPrefix("metrics:");
    return {
      deduplicated: false,
      job: { ...job.toObject(), id: job.id as string },
    };
  },

  async retry(id: string) {
    const job = await jobRepository.findById(id);
    if (!job) throw AppError.notFound("Job not found");
    if (!["failed", "dlq"].includes(job.status)) {
      throw AppError.badRequest("Only failed or DLQ jobs can be retried");
    }
    job.status = "queued";
    job.scheduledFor = new Date();
    job.failedAt = null;
    job.lastError = null;
    if (job.attempts >= job.maxAttempts) {
      job.maxAttempts = job.attempts + 1;
    }
    await job.save();
    await cacheDeleteByPrefix("metrics:");
    return { ...job.toObject(), id: job.id as string };
  },

  async replayDlq(queueName?: string, limit = 50) {
    const filter: Record<string, unknown> = { status: "dlq" };
    if (queueName) filter.queueName = queueName;

    const jobs = await JobModel.find(filter).sort({ failedAt: 1 }).limit(limit);
    let replayed = 0;
    for (const job of jobs) {
      job.status = "queued";
      job.scheduledFor = new Date();
      job.lastError = null;
      job.failedAt = null;
      if (job.attempts >= job.maxAttempts) {
        job.maxAttempts = job.attempts + 1;
      }
      await job.save();
      replayed += 1;
    }
    await cacheDeleteByPrefix("metrics:");
    return { replayed };
  },

  async remove(id: string) {
    const deleted = await JobModel.findByIdAndDelete(id);
    if (!deleted) throw AppError.notFound("Job not found");
    await cacheDeleteByPrefix("metrics:");
  },
};

export const webhookService = {
  async list() {
    const items = await webhookRepository.findAll();
    return items.map((w) => ({ ...w.toObject(), id: w.id as string }));
  },

  async create(input: Record<string, unknown>) {
    const created = await webhookRepository.create({
      ...input,
      secret: generateSigningSecret(),
    });
    return { ...created.toObject(), id: created.id as string };
  },

  async update(id: string, input: Record<string, unknown>) {
    const updated = await webhookRepository.updateById(id, input);
    if (!updated) throw AppError.notFound("Webhook endpoint not found");
    return { ...updated.toObject(), id: updated.id as string };
  },

  async rotateSecret(id: string) {
    const updated = await webhookRepository.updateById(id, { secret: generateSigningSecret() });
    if (!updated) throw AppError.notFound("Webhook endpoint not found");
    return { ...updated.toObject(), id: updated.id as string };
  },

  async remove(id: string) {
    const deleted = await webhookRepository.deleteById(id);
    if (!deleted) throw AppError.notFound("Webhook endpoint not found");
  },

  async sendTestPing(id: string) {
    const endpoint = await webhookRepository.findById(id);
    if (!endpoint) throw AppError.notFound("Webhook endpoint not found");

    const timestamp = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({
      event: "webhook.ping",
      timestamp,
      data: { message: "PulseQueue test delivery" },
    });
    const signature = signWebhookPayload(body, endpoint.secret, timestamp);
    const start = Date.now();

    let statusCode: number | null = null;
    let success = false;
    let responseBody: string | null = null;
    let error: string | null = null;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(endpoint.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-PulseQueue-Event": "webhook.ping",
          "X-PulseQueue-Signature": signature,
        },
        body,
        signal: controller.signal,
      });
      clearTimeout(timeout);
      statusCode = res.status;
      success = res.ok;
      responseBody = (await res.text()).slice(0, 400);
    } catch (err) {
      error = err instanceof Error ? err.message : "Delivery failed";
      logger.warn({ url: endpoint.url, error }, "Test webhook delivery failed");
    }

    const latencyMs = Date.now() - start;
    await deliveryRepository.create({
      webhookId: endpoint._id,
      event: "webhook.ping",
      attemptNumber: 1,
      requestUrl: endpoint.url,
      signatureHeader: signature,
      statusCode,
      latencyMs,
      success,
      responseBody,
      error,
    });

    endpoint.lastDeliveryAt = new Date();
    endpoint.lastStatus = statusCode;
    endpoint.failureCount = success ? 0 : endpoint.failureCount + 1;
    await endpoint.save();

    return { success, statusCode, latencyMs, error, signatureHeader: signature };
  },
};

export const metricsService = {
  async getOverview() {
    const cached = await cacheGet<Record<string, unknown>>("metrics:overview");
    if (cached) return cached;

    const [statusAgg, queueAgg, recentCompleted, totalWebhooks, activeWebhooks] = await Promise.all([
      JobModel.aggregate<{ _id: JobStatus; count: number }>([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      JobModel.aggregate<{ _id: string; total: number; dlq: number; completed: number }>([
        {
          $group: {
            _id: "$queueName",
            total: { $sum: 1 },
            dlq: { $sum: { $cond: [{ $eq: ["$status", "dlq"] }, 1, 0] } },
            completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      JobModel.find({ status: "completed", durationMs: { $ne: null } })
        .sort({ completedAt: -1 })
        .limit(200)
        .select("durationMs completedAt"),
      webhookRepository.findAll().then((w) => w.length),
      webhookRepository.findAll().then((w) => w.filter((x) => x.isActive).length),
    ]);

    const statusCounts: Record<JobStatus, number> = {
      queued: 0,
      active: 0,
      delayed: 0,
      completed: 0,
      failed: 0,
      dlq: 0,
    };
    let totalJobs = 0;
    for (const row of statusAgg) {
      statusCounts[row._id] = row.count;
      totalJobs += row.count;
    }

    const durations = recentCompleted
      .map((j) => j.durationMs ?? 0)
      .sort((a, b) => a - b);
    const percentile = (p: number) =>
      durations.length === 0 ? 0 : durations[Math.min(durations.length - 1, Math.floor(durations.length * p))];

    const finishedCount = statusCounts.completed + statusCounts.failed + statusCounts.dlq;
    const successRate =
      finishedCount === 0 ? 100 : Number(((statusCounts.completed / finishedCount) * 100).toFixed(1));

    // Build 12 two-hour buckets across the last 24h
    const now = Date.now();
    const hourBuckets: Array<{ label: string; completed: number; failed: number }> = [];
    const since = new Date(now - 24 * 60 * 60 * 1000);
    const bucketJobs = await JobModel.find({ createdAt: { $gte: since } }).select("status createdAt");

    for (let i = 11; i >= 0; i--) {
      const start = now - (i + 1) * 2 * 3600 * 1000;
      const end = now - i * 2 * 3600 * 1000;
      const labelDate = new Date(end);
      const label = `${String(labelDate.getHours()).padStart(2, "0")}:00`;
      let completed = 0;
      let failed = 0;
      for (const j of bucketJobs) {
        const ts = j.createdAt.getTime();
        if (ts >= start && ts < end) {
          if (j.status === "completed") completed += 1;
          else if (j.status === "failed" || j.status === "dlq") failed += 1;
        }
      }
      hourBuckets.push({ label, completed, failed });
    }

    const result = {
      kpis: {
        totalJobs,
        queuedCount: statusCounts.queued + statusCounts.delayed,
        activeCount: statusCounts.active,
        dlqCount: statusCounts.dlq,
        successRate,
        p50LatencyMs: percentile(0.5),
        p95LatencyMs: percentile(0.95),
        totalWebhooks,
        activeWebhooks,
      },
      statusCounts,
      queueBreakdown: queueAgg.map((q) => ({
        queueName: q._id,
        total: q.total,
        completed: q.completed,
        dlq: q.dlq,
      })),
      throughput: hourBuckets,
    };

    await cacheSet("metrics:overview", result, 20);
    return result;
  },
};

