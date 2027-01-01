import { Router } from "express";
import {
  authController,
  healthController,
  jobController,
  metricsController,
  queueController,
  webhookController,
} from "../controllers";
import { authenticate, authorize } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate.middleware";
import { asyncHandler } from "../utils/async-handler";
import {
  createQueueSchema,
  createWebhookSchema,
  enqueueJobSchema,
  listJobsQuerySchema,
  loginSchema,
  objectIdSchema,
  replayDlqSchema,
  signupSchema,
  updateQueueSchema,
  updateWebhookSchema,
} from "../validators/schemas";

const apiRouter = Router();

/**
 * @swagger
 * /health:
 *   get:
 *     summary: Service health probe (MongoDB + Redis)
 *     tags: [Health]
 *     responses:
 *       200: { description: Healthy or degraded }
 *       503: { description: MongoDB unavailable }
 */
apiRouter.get("/health", asyncHandler(healthController.check));

// Auth
const authRouter = Router();
/**
 * @swagger
 * /auth/signup:
 *   post:
 *     summary: Register a new operator or viewer account
 *     tags: [Auth]
 */
authRouter.post("/signup", validate({ body: signupSchema }), asyncHandler(authController.signup));
/**
 * @swagger
 * /auth/login:
 *   post:
 *     summary: Sign in and issue access token + HTTP-only refresh cookie
 *     tags: [Auth]
 */
authRouter.post("/login", validate({ body: loginSchema }), asyncHandler(authController.login));
authRouter.post("/refresh", asyncHandler(authController.refresh));
authRouter.post("/logout", asyncHandler(authController.logout));
authRouter.get("/me", authenticate, asyncHandler(authController.me));
apiRouter.use("/auth", authRouter);

// Metrics
/**
 * @swagger
 * /metrics/overview:
 *   get:
 *     summary: Throughput, queue breakdown, latency percentiles, and DLQ counts
 *     tags: [Metrics]
 *     security: [{ bearerAuth: [] }]
 */
apiRouter.get("/metrics/overview", authenticate, asyncHandler(metricsController.overview));

// Queues
const queueRouter = Router();
queueRouter.use(authenticate);
/**
 * @swagger
 * /queues:
 *   get:
 *     summary: List queues with per-status job counts
 *     tags: [Queues]
 *     security: [{ bearerAuth: [] }]
 */
queueRouter.get("/", asyncHandler(queueController.list));
queueRouter.post("/", authorize("admin", "operator"), validate({ body: createQueueSchema }), asyncHandler(queueController.create));
queueRouter.patch("/:id", authorize("admin", "operator"), validate({ params: objectIdSchema, body: updateQueueSchema }), asyncHandler(queueController.update));
queueRouter.delete("/:id", authorize("admin"), validate({ params: objectIdSchema }), asyncHandler(queueController.remove));
apiRouter.use("/queues", queueRouter);

// Jobs
const jobRouter = Router();
jobRouter.use(authenticate);
/**
 * @swagger
 * /jobs:
 *   get:
 *     summary: List jobs with filtering, search, and pagination
 *     tags: [Jobs]
 *     security: [{ bearerAuth: [] }]
 */
jobRouter.get("/", validate({ query: listJobsQuerySchema }), asyncHandler(jobController.list));
jobRouter.post("/", authorize("admin", "operator"), validate({ body: enqueueJobSchema }), asyncHandler(jobController.enqueue));
jobRouter.post("/dlq/replay", authorize("admin", "operator"), validate({ body: replayDlqSchema }), asyncHandler(jobController.replayDlq));
jobRouter.get("/:id", validate({ params: objectIdSchema }), asyncHandler(jobController.getById));
jobRouter.post("/:id/retry", authorize("admin", "operator"), validate({ params: objectIdSchema }), asyncHandler(jobController.retry));
jobRouter.delete("/:id", authorize("admin"), validate({ params: objectIdSchema }), asyncHandler(jobController.remove));
apiRouter.use("/jobs", jobRouter);

// Webhooks
const webhookRouter = Router();
webhookRouter.use(authenticate);
/**
 * @swagger
 * /webhooks:
 *   get:
 *     summary: List configured webhook endpoints
 *     tags: [Webhooks]
 *     security: [{ bearerAuth: [] }]
 */
webhookRouter.get("/", asyncHandler(webhookController.list));
webhookRouter.post("/", authorize("admin", "operator"), validate({ body: createWebhookSchema }), asyncHandler(webhookController.create));
webhookRouter.patch("/:id", authorize("admin", "operator"), validate({ params: objectIdSchema, body: updateWebhookSchema }), asyncHandler(webhookController.update));
webhookRouter.post("/:id/rotate-secret", authorize("admin"), validate({ params: objectIdSchema }), asyncHandler(webhookController.rotateSecret));
webhookRouter.post("/:id/ping", authorize("admin", "operator"), validate({ params: objectIdSchema }), asyncHandler(webhookController.testPing));
webhookRouter.delete("/:id", authorize("admin"), validate({ params: objectIdSchema }), asyncHandler(webhookController.remove));
apiRouter.use("/webhooks", webhookRouter);

export default apiRouter;

