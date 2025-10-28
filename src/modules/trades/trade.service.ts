import { prisma } from "../../db/client";
import { ERROR_CODES } from "../../errors/errorCodes";
import { HttpError } from "../../errors/HttpError";
import { executeTokenSwap } from "../../solana/solana.service";
import type { Trade } from "@prisma/client";

const DEFAULT_SETTLEMENT_TOKEN = "SOL";
const DEFAULT_SLIPPAGE_BPS = 50;

interface BuyTradeInput {
	userId: number;
	token: string;
	amount: number;
	settlementToken?: string;
	userPrivateKey: string;
	dryRun?: boolean;
}

interface SellTradeInput {
	userId: number;
	token: string;
	amount: number;
	settlementToken?: string;
	userPrivateKey: string;
	dryRun?: boolean;
}

export class TradeService {
	async createBuyTrade(input: BuyTradeInput) {
		try {
			const settlementToken =
				input.settlementToken ?? DEFAULT_SETTLEMENT_TOKEN;

			const swapResult = await executeTokenSwap({
				inputToken: settlementToken,
				outputToken: input.token,
				amount: input.amount,
				userPrivateKey: input.userPrivateKey,
				dryRun: input.dryRun,
				mode: "ExactOut",
				slippageBps: DEFAULT_SLIPPAGE_BPS,
			});

			if (!swapResult.pricePerOutputToken) {
				throw new HttpError({
					statusCode: 502,
					message: "Swap did not return executable output price",
					code: ERROR_CODES.SWAP_PRICE_UNAVAILABLE,
				});
			}

			let trade: Trade;
			try {
				trade = await prisma.trade.create({
					data: {
						user_id: input.userId,
						token: input.token,
						side: "buy",
						amount: input.amount,
						price: swapResult.pricePerOutputToken,
						tx_hash: swapResult.txHash,
					},
				});
			} catch (error) {
				throw new HttpError({
					statusCode: 500,
					message: "Failed to persist buy trade",
					code: ERROR_CODES.DATABASE_ERROR,
					originalError: error,
				});
			}

			return {
				...trade,
				total_cost: swapResult.inputAmount,
			};
		} catch (error) {
			if (error instanceof HttpError) {
				throw error;
			}

			throw new HttpError({
				statusCode: 500,
				message: "Failed to execute buy trade",
				code: ERROR_CODES.INTERNAL_SERVER_ERROR,
				originalError: error,
			});
		}
	}

	async createSellTrade(input: SellTradeInput) {
		try {
			const settlementToken =
				input.settlementToken ?? DEFAULT_SETTLEMENT_TOKEN;

			const swapResult = await executeTokenSwap({
				inputToken: input.token,
				outputToken: settlementToken,
				amount: input.amount,
				userPrivateKey: input.userPrivateKey,
				dryRun: input.dryRun,
				mode: "ExactIn",
				slippageBps: DEFAULT_SLIPPAGE_BPS,
			});

			if (!swapResult.pricePerInputToken) {
				throw new HttpError({
					statusCode: 502,
					message: "Swap did not return executable input price",
					code: ERROR_CODES.SWAP_PRICE_UNAVAILABLE,
				});
			}

			let trade: Trade;
			try {
				trade = await prisma.trade.create({
					data: {
						user_id: input.userId,
						token: input.token,
						side: "sell",
						amount: input.amount,
						price: swapResult.pricePerInputToken,
						tx_hash: swapResult.txHash,
					},
				});
			} catch (error) {
				throw new HttpError({
					statusCode: 500,
					message: "Failed to persist sell trade",
					code: ERROR_CODES.DATABASE_ERROR,
					originalError: error,
				});
			}

			return {
				...trade,
				total_revenue: swapResult.outputAmount,
			};
		} catch (error) {
			if (error instanceof HttpError) {
				throw error;
			}

			throw new HttpError({
				statusCode: 500,
				message: "Failed to execute sell trade",
				code: ERROR_CODES.INTERNAL_SERVER_ERROR,
				originalError: error,
			});
		}
	}
}
