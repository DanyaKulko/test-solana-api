import type { FastifyRequest } from "fastify";
import { PnlService } from "./pnl.service";

export class PnlController {
	private pnlService: PnlService;

	constructor() {
		this.pnlService = new PnlService();
	}

	async getPnL(req: FastifyRequest) {
		const { user_id } = req.params as { user_id: string };
		return await this.pnlService.getPnL(Number(user_id));
	}
}
