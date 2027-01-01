import mongoose, { Schema, type Document, type Types } from "mongoose";

export interface IDeliveryAttempt extends Document {
  jobId: Types.ObjectId | null;
  webhookId: Types.ObjectId | null;
  event: string;
  attemptNumber: number;
  requestUrl: string;
  signatureHeader: string;
  statusCode: number | null;
  latencyMs: number;
  success: boolean;
  responseBody: string | null;
  error: string | null;
  createdAt: Date;
}

const deliveryAttemptSchema = new Schema<IDeliveryAttempt>(
  {
    jobId: { type: Schema.Types.ObjectId, ref: "Job", default: null, index: true },
    webhookId: { type: Schema.Types.ObjectId, ref: "WebhookEndpoint", default: null, index: true },
    event: { type: String, required: true },
    attemptNumber: { type: Number, required: true, min: 1 },
    requestUrl: { type: String, required: true },
    signatureHeader: { type: String, required: true },
    statusCode: { type: Number, default: null },
    latencyMs: { type: Number, required: true },
    success: { type: Boolean, required: true },
    responseBody: { type: String, default: null },
    error: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const DeliveryAttemptModel = mongoose.model<IDeliveryAttempt>(
  "DeliveryAttempt",
  deliveryAttemptSchema
);

