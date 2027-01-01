import swaggerJSDoc from "swagger-jsdoc";
import { env } from "./env";

export const swaggerSpec = swaggerJSDoc({
  definition: {
    openapi: "3.0.3",
    info: {
      title: "PulseQueue — Job Queue & Webhook Reliability API",
      version: "1.0.0",
      description:
        "REST API for distributed background job orchestration, idempotent enqueueing, exponential retry backoff, HMAC-signed webhook delivery, and Dead-Letter Queue (DLQ) replay.",
    },
    servers: [{ url: `http://localhost:${env.PORT}/api`, description: "Local server" }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
    },
    tags: [
      { name: "Health", description: "Liveness and dependency probes" },
      { name: "Auth", description: "JWT access + HTTP-only refresh rotation" },
      { name: "Queues", description: "Queue topology, retry policy & pause/resume" },
      { name: "Jobs", description: "Job lifecycle, idempotency & DLQ replay" },
      { name: "Webhooks", description: "Webhook endpoints, HMAC secrets & test pings" },
      { name: "Metrics", description: "Throughput, latency percentiles & health stats" },
    ],
  },
  apis: ["./src/routes/*.ts", "./dist/routes/*.js"],
});

