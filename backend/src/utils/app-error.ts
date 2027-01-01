export class AppError extends Error {
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 500, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }

  static badRequest(message: string, details?: unknown): AppError {
    return new AppError(message, 400, details);
  }
  static unauthorized(message = "Unauthorized"): AppError {
    return new AppError(message, 401);
  }
  static forbidden(message = "Forbidden"): AppError {
    return new AppError(message, 403);
  }
  static notFound(message = "Resource not found"): AppError {
    return new AppError(message, 404);
  }
  static conflict(message: string): AppError {
    return new AppError(message, 409);
  }
}

