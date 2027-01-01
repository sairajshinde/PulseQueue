import { z } from "zod";

export const objectIdSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid resource ID"),
});

export const signupSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
  password: z.string().min(6).max(128),
  role: z.enum(["operator", "viewer"]).default("operator"),
  team: z.string().trim().max(100).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
  password: z.string().min(1),
});

export const createQueueSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens only"),
  description: z.string().trim().max(300).default(""),
  concurrency: z.coerce.number().int().min(1).max(100).default(5),
  maxRetries: z.coerce.number().int().min(0).max(10).default(3),
  backoffMs: z.coerce.number().int().min(500).max(300000).default(5000),
  rateLimitPerSec: z.coerce.number().int().min(1).max(1000).default(50),
});

export const updateQueueSchema = createQueueSchema.omit({ name: true }).extend({
  isPaused: z.boolean().optional(),
}).partial();

export const enqueueJobSchema = z.object({
  queueName: z.string().trim().min(2).max(50).transform((v) => v.toLowerCase()),
  name: z.string().trim().min(2).max(120),
  payload: z.record(z.unknown()).default({}),
  priority: z.coerce.number().int().min(1).max(10).default(5),
  delayMs: z.coerce.number().int().min(0).max(7 * 24 * 3600 * 1000).default(0),
  maxAttempts: z.coerce.number().int().min(1).max(10).optional(),
  idempotencyKey: z.string().trim().min(3).max(120).optional().nullable(),
});

export const listJobsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  queueName: z.string().trim().optional(),
  status: z.enum(["queued", "active", "delayed", "completed", "failed", "dlq"]).optional(),
  search: z.string().trim().max(100).optional(),
});

export const replayDlqSchema = z.object({
  queueName: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const createWebhookSchema = z.object({
  name: z.string().trim().min(2).max(120),
  url: z.string().trim().url().refine((u) => u.startsWith("http://") || u.startsWith("https://"), {
    message: "URL must use http:// or https://",
  }),
  events: z.array(z.string().trim().min(2)).min(1).default(["job.completed", "job.dlq"]),
  isActive: z.boolean().default(true),
});

export const updateWebhookSchema = createWebhookSchema.partial();

