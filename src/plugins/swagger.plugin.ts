import fp from "fastify-plugin";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";

export default fp(async (app) => {
	await app.register(swagger, {
		openapi: {
			info: {
				title: "Solana Trading API",
				description: "API documentation for trade and PnL endpoints",
				version: "1.0.0",
			},
		},
	});

	await app.register(swaggerUi, {
		routePrefix: "/docs",
		uiConfig: {
			docExpansion: "list",
			deepLinking: false,
		},
	});
});
