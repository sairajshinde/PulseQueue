import { UserModel, type UserRole } from "../models/user.model";
import { RefreshTokenModel } from "../models/refresh-token.model";
import { QueueModel } from "../models/queue.model";
import { JobModel, type JobStatus } from "../models/job.model";
import { WebhookEndpointModel } from "../models/webhook-endpoint.model";
import { DeliveryAttemptModel } from "../models/delivery-attempt.model";
import type { Types } from "mongoose";

export const userRepository = {
  findByEmail: (email: string) => UserModel.findOne({ email }),
  findById: (id: string) => UserModel.findById(id),
  create: (data: { name: string; email: string; passwordHash: string; role: UserRole; team?: string }) =>
    UserModel.create(data),
};

export const refreshTokenRepository = {
  create: (data: { userId: string; jti: string; tokenHash: string; expiresAt: Date }) =>
    RefreshTokenModel.create(data),
  findByJti: (jti: string) => RefreshTokenModel.findOne({ jti }),
  revokeByJti: (jti: string) =>
    RefreshTokenModel.updateOne({ jti, revokedAt: null }, { $set: { revokedAt: new Date() } }),
  revokeAllForUser: (userId: string) =>
    RefreshTokenModel.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } }),
};

export const queueRepository = {
  findAll: () => QueueModel.find().sort({ name: 1 }),
  findByName: (name: string) => QueueModel.findOne({ name }),
  findById: (id: string) => QueueModel.findById(id),
  create: (data: Record<string, unknown>) => QueueModel.create(data),
  updateById: (id: string, data: Record<string, unknown>) =>
    QueueModel.findByIdAndUpdate(id, { $set: data }, { new: true }),
  deleteById: (id: string) => QueueModel.findByIdAndDelete(id),
};

export const jobRepository = {
  findById: (id: string) => JobModel.findById(id),
  findByIdempotencyKey: (key: string) => JobModel.findOne({ idempotencyKey: key }),
  create: (data: Record<string, unknown>) => JobModel.create(data),
  async findPaginated(params: {
    page: number;
    limit: number;
    queueName?: string;
    status?: JobStatus;
    search?: string;
  }) {
    const filter: Record<string, unknown> = {};
    if (params.queueName) filter.queueName = params.queueName;
    if (params.status) filter.status = params.status;
    if (params.search) {
      filter.$or = [
        { name: { $regex: params.search, $options: "i" } },
        { queueName: { $regex: params.search, $options: "i" } },
        { idempotencyKey: { $regex: params.search, $options: "i" } },
      ];
    }
    const [items, total] = await Promise.all([
      JobModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((params.page - 1) * params.limit)
        .limit(params.limit),
      JobModel.countDocuments(filter),
    ]);
    return { items, total };
  },
  getQueueCounts: () =>
    JobModel.aggregate<{ _id: { queueName: string; status: JobStatus }; count: number }>([
      { $group: { _id: { queueName: "$queueName", status: "$status" }, count: { $sum: 1 } } },
    ]),
  claimNextReady: (pausedQueueNames: string[]) =>
    JobModel.findOneAndUpdate(
      {
        status: { $in: ["queued", "delayed"] },
        scheduledFor: { $lte: new Date() },
        ...(pausedQueueNames.length > 0 ? { queueName: { $nin: pausedQueueNames } } : {}),
      },
      {
        $set: { status: "active", startedAt: new Date() },
        $inc: { attempts: 1 },
      },
      { sort: { priority: -1, scheduledFor: 1 }, new: true }
    ),
};

export const webhookRepository = {
  findAll: () => WebhookEndpointModel.find().sort({ createdAt: -1 }),
  findById: (id: string) => WebhookEndpointModel.findById(id),
  findActiveByEvent: (event: string) =>
    WebhookEndpointModel.find({ isActive: true, events: event }),
  create: (data: Record<string, unknown>) => WebhookEndpointModel.create(data),
  updateById: (id: string, data: Record<string, unknown>) =>
    WebhookEndpointModel.findByIdAndUpdate(id, { $set: data }, { new: true }),
  deleteById: (id: string) => WebhookEndpointModel.findByIdAndDelete(id),
};

export const deliveryRepository = {
  findByJobId: (jobId: string | Types.ObjectId) =>
    DeliveryAttemptModel.find({ jobId }).sort({ createdAt: -1 }),
  findByWebhookId: (webhookId: string | Types.ObjectId, limit = 20) =>
    DeliveryAttemptModel.find({ webhookId }).sort({ createdAt: -1 }).limit(limit),
  create: (data: Record<string, unknown>) => DeliveryAttemptModel.create(data),
};

