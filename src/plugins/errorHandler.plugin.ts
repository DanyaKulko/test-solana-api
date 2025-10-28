import type { FastifyError, FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";
import { ERROR_CODES } from "../errors/errorCodes";
import { HttpError } from "../errors/HttpError";
import logger from "../utils/logger";

const errorHandlerPlugin: FastifyPluginAsync = async (fastify) => {
	fastify.setErrorHandler(
		async (err: HttpError | FastifyError, _request, reply) => {
			if (err instanceof HttpError) {
				logger.error({
					message: err.message,
					code: err.code,
					statusCode: err.statusCode,
					details: err.details,
					cause:
						err.originalError instanceof Error
							? err.originalError.message
							: err.originalError,
					stack:
						err.originalError instanceof Error
							? err.originalError.stack
							: err.stack,
				});
			} else {
				logger.error({
					message: err.message,
					statusCode: err.statusCode,
					stack: err.stack,
				});
			}

			if (err instanceof HttpError) {
				return reply.code(err.statusCode).send({
					error: {
						code: err.code,
						message: err.message,
						...(err.details ? { details: err.details } : {}),
					},
				});
			}

			if (err.validation) {
				return reply.code(400).send({
					error: {
						code: ERROR_CODES.VALIDATION_FAILED,
						message: "Request validation failed",
					},
				});
			}

			if (err.statusCode === 429) {
				return reply.code(429).send({
					error: {
						code: ERROR_CODES.RATE_LIMITED,
						message: "Too many requests",
					},
				});
			}

			reply.code(err.statusCode || 500).send({
				error: {
					code: ERROR_CODES.INTERNAL_SERVER_ERROR,
					message: "Internal server error",
				},
			});
		},
	);

	fastify.setNotFoundHandler((_request, reply) => {
		reply.code(404).send({
			error: {
				code: ERROR_CODES.ROUTE_NOT_FOUND,
				message: "Route not found",
			},
		});
	});
};

export default fp(errorHandlerPlugin, {
	name: "errorHandler",
	dependencies: ["logger"],
});
