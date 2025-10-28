import type { FastifySchema } from "fastify";

export const buyTradeSchema: FastifySchema = {
	body: {
		type: "object",
		required: ["user_id", "token", "amount", "user_private_key"],
		properties: {
			user_id: { type: "integer", minimum: 1 },
			token: { type: "string", minLength: 1 },
			amount: { type: "number", exclusiveMinimum: 0 },
			settlement_token: { type: "string", minLength: 1 },
			user_private_key: { type: "string", minLength: 1 },
			dry_run: { type: "boolean" },
		},
		additionalProperties: false,
	},
};

export const sellTradeSchema: FastifySchema = {
	body: {
		type: "object",
		required: ["user_id", "token", "amount", "user_private_key"],
		properties: {
			user_id: { type: "integer", minimum: 1 },
			token: { type: "string", minLength: 1 },
			amount: { type: "number", exclusiveMinimum: 0 },
			settlement_token: { type: "string", minLength: 1 },
			user_private_key: { type: "string", minLength: 1 },
			dry_run: { type: "boolean" },
		},
		additionalProperties: false,
	},
};
