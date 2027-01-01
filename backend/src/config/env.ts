import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const booleanString = z
  .string()
  .optional()
  .transform((value) => value === "true" || value === "1");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),

  MONGO_URI: z.string().min(1).default("mongodb://127.0.0.1:27017/pulsequeue"),
  REDIS_URL: z.string().optional(),

  JWT_ACCESS_SECRET: z.string().min(16).default("dev-only-access-secret-change-in-production"),
  JWT_REFRESH_SECRET: z.string().min(16).default("dev-only-refresh-secret-change-in-production"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().positive().default(7),
  COOKIE_SECURE: booleanString,

  WORKER_ENABLED: z
    .string()
    .optional()
    .transform((value) => (value === undefined ? true : value !== "false" && value !== "0")),
  WORKER_POLL_INTERVAL_MS: z.coerce.number().int().min(500).max(60000).default(3000),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGIN.split(",").map((s) => s.trim()).filter(Boolean),
};

