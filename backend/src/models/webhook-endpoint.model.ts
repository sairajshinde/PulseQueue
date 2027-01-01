import mongoose, { Schema, type Document } from "mongoose";

export interface IWebhookEndpoint extends Document {
  name: string;
  url: string;
  secret: string;
  events: string[];
  isActive: boolean;
  failureCount: number;
  lastStatus: number | null;
  lastDeliveryAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const webhookSchema = new Schema<IWebhookEndpoint>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    url: { type: String, required: true, trim: true },
    secret: { type: String, required: true },
    events: { type: [String], default: ["job.completed", "job.dlq"] },
    isActive: { type: Boolean, default: true },
    failureCount: { type: Number, default: 0 },
    lastStatus: { type: Number, default: null },
    lastDeliveryAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const WebhookEndpointModel = mongoose.model<IWebhookEndpoint>(
  "WebhookEndpoint",
  webhookSchema
);

