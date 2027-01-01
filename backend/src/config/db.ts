import mongoose from "mongoose";
import { env } from "./env";
import { logger } from "./logger";

export async function connectDB(): Promise<void> {
  mongoose.set("strictQuery", true);
  await mongoose.connect(env.MONGO_URI, {
    serverSelectionTimeoutMS: 8000,
    maxPoolSize: 15,
  });
  logger.info(
    { host: mongoose.connection.host, db: mongoose.connection.name },
    "MongoDB connected"
  );
}

export async function pingDB(): Promise<"up" | "down"> {
  try {
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
      return "down";
    }
    await mongoose.connection.db.admin().ping();
    return "up";
  } catch (err) {
    logger.warn({ err }, "MongoDB health ping failed");
    return "down";
  }
}

export async function closeDB(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

