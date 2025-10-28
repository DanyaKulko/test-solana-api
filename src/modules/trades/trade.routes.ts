import type { FastifyInstance } from "fastify";
import { TradeController } from "./trade.controller";
import { buyTradeSchema, sellTradeSchema } from "./trade.schema";

export default async function tradeRoutes(app: FastifyInstance) {
	const controller = new TradeController();

	app.post("/buy", {
		schema: buyTradeSchema,
		handler: controller.handleBuy.bind(controller),
	});

	app.post("/sell", {
		schema: sellTradeSchema,
		handler: controller.handleSell.bind(controller),
	});
}
