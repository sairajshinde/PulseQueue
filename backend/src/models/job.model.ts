import mongoose, { Schema, type Document, type Types } from "mongoose";

export type JobStatus = "queued" | "active" | "delayed" | "completed" | "failed" | "dlq";

export interface IJob extends Document {
  queueId: Types.ObjectId;
  queueName: string;
  name: string;
  payload: Record<string, unknown>;
  status: JobStatus;
  priority: number;
  attempts: number;
  maxAttempts: number;
  backoffMs: number;
  idempotencyKey: string | null;
  scheduledFor: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  failedAt: Date | null;
  durationMs: number | null;
  result: Record<string, unknown> | null;
  lastError: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const jobSchema = new Schema<IJob>(
  {
    queueId: { type: Schema.Types.ObjectId, ref: "Queue", required: true, index: true },
    queueName: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    payload: { type: Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ["queued", "active", "delayed", "completed", "failed", "dlq"],
      default: "queued",
      index: true,
    },
    priority: { type: Number, default: 5, min: 1, max: 10 },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 3 },
    backoffMs: { type: Number, default: 5000 },
    idempotencyKey: { type: String, default: null },
    scheduledFor: { type: Date, default: () => new Date(), index: true },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    failedAt: { type: Date, default: null },
    durationMs: { type: Number, default: null },
    result: { type: Schema.Types.Mixed, default: null },
    lastError: { type: String, default: null },
    createdBy: { type: String, default: "system" },
  },
  { timestamps: true }
);

jobSchema.index({ idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } });
jobSchema.index({ status: 1, scheduledFor: 1, priority: -1 });
jobSchema.index({ queueName: 1, status: 1, createdAt: -1 });

export const JobModel = mongoose.model<IJob>("Job", jobSchema);

