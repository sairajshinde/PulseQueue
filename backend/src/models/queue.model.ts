import mongoose, { Schema, type Document } from "mongoose";

export interface IQueue extends Document {
  name: string;
  description: string;
  concurrency: number;
  maxRetries: number;
  backoffMs: number;
  rateLimitPerSec: number;
  isPaused: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const queueSchema = new Schema<IQueue>(
  {
    name: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: "", trim: true },
    concurrency: { type: Number, default: 5, min: 1, max: 100 },
    maxRetries: { type: Number, default: 3, min: 0, max: 10 },
    backoffMs: { type: Number, default: 5000, min: 500, max: 300000 },
    rateLimitPerSec: { type: Number, default: 50, min: 1, max: 1000 },
    isPaused: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const QueueModel = mongoose.model<IQueue>("Queue", queueSchema);

