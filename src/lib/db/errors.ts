/** Error with explicit HTTP status code for API route translation. */
export class HttpAppError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpAppError";
    this.status = status;
  }
}

export function getErrorStatusAndMessage(
  err: unknown,
  fallbackMessage = "Operation failed",
  fallbackStatus = 400
): { status: number; message: string } {
  if (err instanceof HttpAppError) {
    return { status: err.status, message: err.message };
  }
  if (err instanceof Error) {
    return { status: fallbackStatus, message: err.message || fallbackMessage };
  }
  return { status: fallbackStatus, message: fallbackMessage };
}

