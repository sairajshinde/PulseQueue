import http from "http";
import { createApp } from "./app";
import { closeDB, connectDB } from "./config/db";
import { env } from "./config/env";
import { logger } from "./config/logger";
import { closeRedis, connectRedis } from "./config/redis";
import { startWorker, stopWorker } from "./workers/job-worker";

async function bootstrap() {
  await connectDB();
  await connectRedis();

  const app = createApp();
  const server = http.createServer(app);
  server.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, docs: `http://localhost:${env.PORT}/api-docs`, health: `http://localhost:${env.PORT}/api/health` },
      "PulseQueue API server started"
    );
    startWorker();
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down...");
    stopWorker();
    server.close(async () => {
      await closeRedis();
      await closeDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

bootstrap().catch((err) => {
  logger.fatal({ err }, "Failed to start PulseQueue backend");
  process.exit(1);
});

