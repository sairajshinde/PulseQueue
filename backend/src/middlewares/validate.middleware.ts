import type { Request, Response, NextFunction } from "express";
import type { ZodTypeAny } from "zod";
import { AppError } from "../utils/app-error";

export function validate(schemas: { body?: ZodTypeAny; query?: ZodTypeAny; params?: ZodTypeAny }) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (schemas.body) {
      const r = schemas.body.safeParse(req.body);
      if (!r.success) {
        next(AppError.badRequest("Validation failed", r.error.flatten().fieldErrors));
        return;
      }
      req.body = r.data;
    }
    if (schemas.query) {
      const r = schemas.query.safeParse(req.query);
      if (!r.success) {
        next(AppError.badRequest("Invalid query parameters", r.error.flatten().fieldErrors));
        return;
      }
      req.query = r.data as Request["query"];
    }
    if (schemas.params) {
      const r = schemas.params.safeParse(req.params);
      if (!r.success) {
        next(AppError.badRequest("Invalid URL parameters", r.error.flatten().fieldErrors));
        return;
      }
      req.params = r.data as Request["params"];
    }
    next();
  };
}

