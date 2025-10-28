import { prisma } from "../../db/client";

export class PnlService {
	async getPnL(user_id: number) {
		const trades = await prisma.trade.findMany({ where: { user_id } });

		const byToken: Record<string, { buy: number; sell: number }> = {};

		for (const t of trades) {
			if (!byToken[t.token]) byToken[t.token] = { buy: 0, sell: 0 };
			if (t.side === "buy") byToken[t.token].buy += t.amount * t.price;
			else byToken[t.token].sell += t.amount * t.price;
		}

		const tokens = Object.entries(byToken).map(
			([token, { buy, sell }]) => ({
				token,
				pnl: Number((sell - buy).toFixed(2)),
			}),
		);

		const total_pnl = tokens.reduce((acc, { pnl }) => acc + pnl, 0);

		return { user_id, tokens, total_pnl };
	}
}
