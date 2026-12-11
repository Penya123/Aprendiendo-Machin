import type { ApiError } from "@deskathon/contracts";

type ErrorCode = ApiError["error"]["code"];

const STATUS = {
  invalid_request: 400,
  unauthorized: 401,
  not_found: 404,
  unit_not_ready: 409,
  internal_error: 500,
} as const satisfies Record<ErrorCode, number>;

/** Error con un mensaje que puede ver el alumno. app.ts lo convierte en apiErrorSchema. */
export class HttpError extends Error {
  readonly status: (typeof STATUS)[ErrorCode];

  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.status = STATUS[code];
  }
}
