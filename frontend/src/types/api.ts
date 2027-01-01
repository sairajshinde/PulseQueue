export type UserRole = "admin" | "operator" | "viewer";
export type JobStatus = "queued" | "active" | "delayed" | "completed" | "failed" | "dlq";

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  details?: Record<string, string[]>;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  team: string;
  createdAt: string;
}

export interface AuthSession {
  accessToken: string;
  user: User;
}

export interface QueueItem {
  id: string;
  name: string;
  description: string;
  concurrency: number;
  maxRetries: number;
  backoffMs: number;
  rateLimitPerSec: number;
  isPaused: boolean;
  counts: Record<JobStatus, number>;
}

export interface DeliveryAttempt {
  id: string;
  jobId: string | null;
  webhookId: string | null;
  event: string;
  attemptNumber: number;
  requestUrl: string;
  signatureHeader: string;
  statusCode: number | null;
  latencyMs: number;
  success: boolean;
  responseBody: string | null;
  error: string | null;
  createdAt: string;
}

export interface JobItem {
  id: string;
  queueId: string;
  queueName: string;
  name: string;
  payload: Record<string, unknown>;
  status: JobStatus;
  priority: number;
  attempts: number;
  maxAttempts: number;
  backoffMs: number;
  idempotencyKey: string | null;
  scheduledFor: string;
  completedAt: string | null;
  failedAt: string | null;
  durationMs: number | null;
  result: Record<string, unknown> | null;
  lastError: string | null;
  createdBy: string;
  createdAt: string;
  deliveryAttempts?: DeliveryAttempt[];
}

export interface PaginatedJobs {
  items: JobItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface WebhookEndpoint {
  id: string;
  name: string;
  url: string;
  secret: string;
  events: string[];
  isActive: boolean;
  failureCount: number;
  lastStatus: number | null;
  lastDeliveryAt: string | null;
  createdAt: string;
}

export interface MetricsOverview {
  kpis: {
    totalJobs: number;
    queuedCount: number;
    activeCount: number;
    dlqCount: number;
    successRate: number;
    p50LatencyMs: number;
    p95LatencyMs: number;
    totalWebhooks: number;
    activeWebhooks: number;
  };
  statusCounts: Record<JobStatus, number>;
  queueBreakdown: Array<{ queueName: string; total: number; completed: number; dlq: number }>;
  throughput: Array<{ label: string; completed: number; failed: number }>;
}

