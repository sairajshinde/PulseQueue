import bcrypt from "bcrypt";
import { env } from "../config/env";
import { refreshTokenRepository, userRepository } from "../repositories";
import { AppError } from "../utils/app-error";
import {
  generateJti,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../utils/jwt";
import type { IUser, UserRole } from "../models/user.model";

async function issueSession(user: IUser) {
  const userId = user.id as string;
  const jti = generateJti();
  const accessToken = signAccessToken({
    sub: userId,
    email: user.email,
    role: user.role,
    name: user.name,
  });
  const refreshToken = signRefreshToken(userId, jti);
  const refreshExpiresAt = new Date(
    Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000
  );

  await refreshTokenRepository.create({
    userId,
    jti,
    tokenHash: hashToken(refreshToken),
    expiresAt: refreshExpiresAt,
  });

  return { accessToken, refreshToken, refreshExpiresAt, user: user.toPublicJSON() };
}

export const authService = {
  async signup(input: {
    name: string;
    email: string;
    password: string;
    role: Exclude<UserRole, "admin">;
    team?: string;
  }) {
    const existing = await userRepository.findByEmail(input.email);
    if (existing) throw AppError.conflict("An account with this email already exists");
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await userRepository.create({
      name: input.name,
      email: input.email,
      passwordHash,
      role: input.role,
      team: input.team,
    });
    return issueSession(user);
  },

  async login(input: { email: string; password: string }) {
    const user = await userRepository.findByEmail(input.email);
    if (!user) throw AppError.unauthorized("Invalid email or password");
    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) throw AppError.unauthorized("Invalid email or password");
    return issueSession(user);
  },

  async refresh(rawToken: string | undefined) {
    if (!rawToken) throw AppError.unauthorized("Missing refresh token");
    let payload;
    try {
      payload = verifyRefreshToken(rawToken);
    } catch {
      throw AppError.unauthorized("Invalid or expired refresh token");
    }
    const stored = await refreshTokenRepository.findByJti(payload.jti);
    if (!stored || stored.userId.toString() !== payload.sub) {
      throw AppError.unauthorized("Refresh token not recognized");
    }
    if (stored.revokedAt) {
      await refreshTokenRepository.revokeAllForUser(payload.sub);
      throw AppError.unauthorized("Refresh token already rotated. Please sign in again.");
    }
    if (stored.expiresAt.getTime() < Date.now() || stored.tokenHash !== hashToken(rawToken)) {
      await refreshTokenRepository.revokeAllForUser(payload.sub);
      throw AppError.unauthorized("Refresh token invalid or expired");
    }
    const user = await userRepository.findById(payload.sub);
    if (!user) throw AppError.unauthorized("User no longer exists");
    await refreshTokenRepository.revokeByJti(payload.jti);
    return issueSession(user);
  },

  async logout(rawToken: string | undefined) {
    if (!rawToken) return;
    try {
      const payload = verifyRefreshToken(rawToken);
      await refreshTokenRepository.revokeByJti(payload.jti);
    } catch {
      // Best effort
    }
  },

  async getMe(userId: string) {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found");
    return user.toPublicJSON();
  },
};

