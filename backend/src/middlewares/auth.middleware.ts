import type { Request, Response, NextFunction } from "express";
import { UserModel, type UserRole } from "../models/user.model";
import { AppError } from "../utils/app-error";
import { verifyAccessToken } from "../utils/jwt";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      throw AppError.unauthorized("Missing Bearer token");
    }
    const payload = verifyAccessToken(header.slice(7).trim());
    const user = await UserModel.findById(payload.sub).select("name email role");
    if (!user) throw AppError.unauthorized("Account no longer exists");
    req.user = {
      id: user.id as string,
      name: user.name,
      email: user.email,
      role: user.role,
    };
    next();
  } catch (err) {
    next(err instanceof AppError ? err : AppError.unauthorized("Invalid or expired token"));
  }
}

export function authorize(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(AppError.unauthorized());
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(AppError.forbidden(`Requires role: ${roles.join(", ")}`));
      return;
    }
    next();
  };
}

