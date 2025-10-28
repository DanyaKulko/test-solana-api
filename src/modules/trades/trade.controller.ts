import type { FastifyRequest } from "fastify";
import { TradeService } from "./trade.service";
import type { TradeBuyRequest, TradeSellRequest } from "./trade.types";

const tradeService = new TradeService();

export class TradeController {
	async handleBuy(req: FastifyRequest<TradeBuyRequest>) {
		const {
			user_id,
			token,
			amount,
			settlement_token,
			user_private_key,
			dry_run,
		} = req.body;

		return tradeService.createBuyTrade({
			userId: user_id,
			token,
			amount,
			settlementToken: settlement_token,
			userPrivateKey: user_private_key,
			dryRun: Boolean(dry_run),
		});
	}

	async handleSell(req: FastifyRequest<TradeSellRequest>) {
		const {
			user_id,
			token,
			amount,
			settlement_token,
			user_private_key,
			dry_run,
		} = req.body;

		return tradeService.createSellTrade({
			userId: user_id,
			token,
			amount,
			settlementToken: settlement_token,
			userPrivateKey: user_private_key,
			dryRun: Boolean(dry_run),
		});
	}
}
