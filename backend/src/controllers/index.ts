import type { Request, Response } from "express";
import { env } from "../config/env";
import { pingDB } from "../config/db";
import { pingRedis } from "../config/redis";
import { authService } from "../services/auth.service";
import { jobService, metricsService, queueService, webhookService } from "../services";
import type { JobStatus } from "../models/job.model";

const REFRESH_COOKIE = "pulsequeue_refresh_token";
const COOKIE_SAMESITE = (process.env.COOKIE_SAMESITE as "lax" | "none" | "strict") || "lax";
const COOKIE_SECURE_FLAG = COOKIE_SAMESITE === "none" || env.COOKIE_SECURE || env.NODE_ENV === "production";

function setRefreshCookie(res: Response, token: string, expiresAt: Date) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: COOKIE_SECURE_FLAG,
    sameSite: COOKIE_SAMESITE,
    path: "/api/auth",
    expires: expiresAt,
  });
}

function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: COOKIE_SECURE_FLAG,
    sameSite: COOKIE_SAMESITE,
    path: "/api/auth",
  });
}

export const healthController = {
  async check(_req: Request, res: Response) {
    const [db, redis] = await Promise.all([pingDB(), pingRedis()]);
    const status = db === "down" ? "error" : redis === "down" ? "degraded" : "ok";
    res.status(db === "down" ? 503 : 200).json({
      status,
      db,
      redis,
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  },
};

export const authController = {
  async signup(req: Request, res: Response) {
    const session = await authService.signup(req.body);
    setRefreshCookie(res, session.refreshToken, session.refreshExpiresAt);
    res.status(201).json({
      success: true,
      data: { accessToken: session.accessToken, user: session.user },
    });
  },
  async login(req: Request, res: Response) {
    const session = await authService.login(req.body);
    setRefreshCookie(res, session.refreshToken, session.refreshExpiresAt);
    res.json({
      success: true,
      data: { accessToken: session.accessToken, user: session.user },
    });
  },
  async refresh(req: Request, res: Response) {
    const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    try {
      const session = await authService.refresh(raw);
      setRefreshCookie(res, session.refreshToken, session.refreshExpiresAt);
      res.json({
        success: true,
        data: { accessToken: session.accessToken, user: session.user },
      });
    } catch (err) {
      clearRefreshCookie(res);
      throw err;
    }
  },
  async logout(req: Request, res: Response) {
    await authService.logout(req.cookies?.[REFRESH_COOKIE] as string | undefined);
    clearRefreshCookie(res);
    res.json({ success: true, message: "Signed out" });
  },
  async me(req: Request, res: Response) {
    const user = await authService.getMe(req.user!.id);
    res.json({ success: true, data: user });
  },
};

export const queueController = {
  async list(_req: Request, res: Response) {
    const data = await queueService.listWithCounts();
    res.json({ success: true, data });
  },
  async create(req: Request, res: Response) {
    const data = await queueService.create(req.body);
    res.status(201).json({ success: true, data });
  },
  async update(req: Request, res: Response) {
    const data = await queueService.update(req.params.id, req.body);
    res.json({ success: true, data });
  },
  async remove(req: Request, res: Response) {
    await queueService.remove(req.params.id);
    res.json({ success: true, message: "Queue deleted" });
  },
};

export const jobController = {
  async list(req: Request, res: Response) {
    const data = await jobService.list(
      req.query as unknown as {
        page: number;
        limit: number;
        queueName?: string;
        status?: JobStatus;
        search?: string;
      }
    );
    res.json({ success: true, data });
  },
  async getById(req: Request, res: Response) {
    const data = await jobService.getById(req.params.id);
    res.json({ success: true, data });
  },
  async enqueue(req: Request, res: Response) {
    const result = await jobService.enqueue(req.body, req.user!.email);
    res.status(result.deduplicated ? 200 : 201).json({ success: true, data: result });
  },
  async retry(req: Request, res: Response) {
    const data = await jobService.retry(req.params.id);
    res.json({ success: true, data });
  },
  async replayDlq(req: Request, res: Response) {
    const data = await jobService.replayDlq(req.body.queueName, req.body.limit);
    res.json({ success: true, data });
  },
  async remove(req: Request, res: Response) {
    await jobService.remove(req.params.id);
    res.json({ success: true, message: "Job deleted" });
  },
};

export const webhookController = {
  async list(_req: Request, res: Response) {
    const data = await webhookService.list();
    res.json({ success: true, data });
  },
  async create(req: Request, res: Response) {
    const data = await webhookService.create(req.body);
    res.status(201).json({ success: true, data });
  },
  async update(req: Request, res: Response) {
    const data = await webhookService.update(req.params.id, req.body);
    res.json({ success: true, data });
  },
  async rotateSecret(req: Request, res: Response) {
    const data = await webhookService.rotateSecret(req.params.id);
    res.json({ success: true, data });
  },
  async testPing(req: Request, res: Response) {
    const data = await webhookService.sendTestPing(req.params.id);
    res.json({ success: true, data });
  },
  async remove(req: Request, res: Response) {
    await webhookService.remove(req.params.id);
    res.json({ success: true, message: "Webhook deleted" });
  },
};

export const metricsController = {
  async overview(_req: Request, res: Response) {
    const data = await metricsService.getOverview();
    res.json({ success: true, data });
  },
};

