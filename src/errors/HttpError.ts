import type { ErrorCode } from "./errorCodes";

interface HttpErrorParams {
	statusCode: number;
	message: string;
	code: ErrorCode;
	details?: Record<string, unknown>;
	originalError?: unknown;
}

export class HttpError extends Error {
	public readonly statusCode: number;

	public readonly code: ErrorCode;

	public readonly details?: Record<string, unknown>;

	public readonly originalError?: unknown;

	constructor({
		statusCode,
		message,
		code,
		details,
		originalError,
	}: HttpErrorParams) {
		super(message);
		this.statusCode = statusCode;
		this.code = code;
		this.details = details;
		this.originalError = originalError;
	}
}
