import fastify, { type FastifyInstance } from "fastify";
import logger from "./utils/logger";
import loggerPlugin from "./plugins/logger.plugin";
import { prisma } from "./db/client";
import errorHandlerPlugin from "./plugins/errorHandler.plugin";
import config from "./config";
import pnlRoutes from "./modules/pnl/pnl.routes";
import tradeRoutes from "./modules/trades/trade.routes";
import swaggerPlugin from "./plugins/swagger.plugin";

async function buildServer(): Promise<FastifyInstance> {
	const server = fastify({ logger: false, trustProxy: true });
	await prisma.$connect();
	logger.info("Connected to Prisma database");

	await registerPlugins(server);
	await registerRoutes(server);

	for (const signal of ["SIGINT", "SIGTERM"]) {
		process.on(signal, async () => {
			logger.error(`Received ${signal}, closing server.`);
			await server.close();
			await prisma.$disconnect();
			process.exit(0);
		});
	}

	return server;
}

async function registerPlugins(server: FastifyInstance): Promise<void> {
	try {
		await server.register(loggerPlugin);
		await server.register(swaggerPlugin);
		await server.register(errorHandlerPlugin);
	} catch (error) {
		logger.error("Error registering plugins", error);
		throw error;
	}
}

async function registerRoutes(server: FastifyInstance): Promise<void> {
	try {
		await server.register(pnlRoutes, { prefix: "api/pnl" });
		await server.register(tradeRoutes, { prefix: "api/trades" });
	} catch (error) {
		logger.error("Error registering routes", { error });
		throw error;
	}
}

buildServer().then(async (server) => {
	try {
		await server.listen({ host: "0.0.0.0", port: config.PORT });
		logger.info(`Server listening at http://localhost:${config.PORT}`);
		logger.info(
			`Swagger docs available at http://localhost:${config.PORT}/docs`,
		);
	} catch (error) {
		logger.error("Error starting server", { error });
	}
});

export default buildServer;
