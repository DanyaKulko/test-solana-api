import type { FastifyInstance } from "fastify";
import { PnlController } from "./pnl.controller";
import { getPnlByUserIdSchema } from "./pnl.schema";

export default async function pnlRoutes(app: FastifyInstance) {
	const controller = new PnlController();

	app.get("/:user_id", {
		schema: getPnlByUserIdSchema,
		handler: controller.getPnL.bind(controller),
	});
}
