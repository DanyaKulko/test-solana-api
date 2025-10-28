import logger from "../utils/logger";

export async function getTokenPrice(mint: string): Promise<number> {
	try {
		const url = `https://lite-api.jup.ag/price/v3?ids=${mint}`;
		const res = await fetch(url);
		const data = await res.json();

		const obj = data[mint];
		if (obj && typeof obj.usdPrice === "number") {
			return Number(obj.usdPrice.toFixed(6));
		}

		return 0;
	} catch (e) {
		logger.error("Jupiter API error:", { e });
		return 0;
	}
}
