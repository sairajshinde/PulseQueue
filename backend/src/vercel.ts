import express from "express";
import { createApp } from "./app";
import { connectDB } from "./config/db";
import { connectRedis } from "./config/redis";

const app = express();
let readyPromise: Promise<void> | null = null;

async function ensureReady(): Promise<void> {
  if (!readyPromise) {
    readyPromise = (async () => {
      await connectDB();
      await connectRedis();
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

const innerApp = createApp();

app.use((_req, _res, next) => {
  ensureReady()
    .then(() => next())
    .catch(next);
});

app.use(innerApp);

export default app;

