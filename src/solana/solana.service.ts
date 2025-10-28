import {
	Connection,
	Keypair,
	PublicKey,
	VersionedTransaction,
} from "@solana/web3.js";
import {
	getAccount,
	getAssociatedTokenAddressSync,
	getMint,
	TokenAccountNotFoundError,
	TokenInvalidAccountOwnerError,
} from "@solana/spl-token";
import bs58 from "bs58";
import config from "../config";
import { ERROR_CODES } from "../errors/errorCodes";
import { HttpError } from "../errors/HttpError";

const connection = new Connection(config.SOLANA_RPC_URL, "confirmed");
const SOL_MINT = "So11111111111111111111111111111111111111112";
const SOL_DECIMALS = 9;

export type SwapMode = "ExactIn" | "ExactOut";

interface ExecuteTokenSwapParams {
	inputToken: string;
	outputToken: string;
	amount: number;
	userPrivateKey: string;
	dryRun?: boolean;
	mode: SwapMode;
	slippageBps?: number;
}

interface ExecuteTokenSwapResult {
	txHash: string;
	simulated?: unknown;
	inputAmount: number;
	outputAmount: number;
	pricePerInputToken?: number;
	pricePerOutputToken?: number;
}

export function parseKeypairFromString(keyStr: string): Keypair {
	try {
		if (!keyStr) {
			throw new HttpError({
				statusCode: 400,
				message: "Private key is required",
				code: ERROR_CODES.INVALID_PRIVATE_KEY,
			});
		}

		const trimmedKey = keyStr.trim();
		const secret = trimmedKey.startsWith("[")
			? Uint8Array.from(JSON.parse(trimmedKey))
			: bs58.decode(trimmedKey);

		return Keypair.fromSecretKey(secret);
	} catch (error) {
		if (error instanceof HttpError) {
			throw error;
		}

		throw new HttpError({
			statusCode: 400,
			message:
				"Invalid private key format. Provide base58 or JSON array of bytes.",
			code: ERROR_CODES.INVALID_PRIVATE_KEY,
			originalError: error,
		});
	}
}

function resolveMintAddress(token: string): string {
	if (!token) {
		throw new HttpError({
			statusCode: 400,
			message: "Token identifier is required",
			code: ERROR_CODES.INVALID_TOKEN_IDENTIFIER,
		});
	}

	if (token.toUpperCase() === "SOL") {
		return SOL_MINT;
	}

	try {
		new PublicKey(token);
		return token;
	} catch (error) {
		throw new HttpError({
			statusCode: 400,
			message: "Invalid token mint address provided",
			code: ERROR_CODES.INVALID_TOKEN_IDENTIFIER,
			originalError: error,
		});
	}
}

async function getTokenDecimals(mintAddress: string): Promise<number> {
	if (mintAddress === SOL_MINT) {
		return SOL_DECIMALS;
	}

	try {
		const mint = await getMint(connection, new PublicKey(mintAddress));
		return mint.decimals;
	} catch (error) {
		throw new HttpError({
			statusCode: 400,
			message:
				"Unable to retrieve token metadata for the provided mint address",
			code: ERROR_CODES.INVALID_TOKEN_IDENTIFIER,
			originalError: error,
		});
	}
}

function toBaseUnits(
	amount: number,
	decimals: number,
	rounding: "floor" | "ceil",
): bigint {
	if (!Number.isFinite(amount) || amount <= 0) {
		throw new HttpError({
			statusCode: 400,
			message: "Amount must be greater than zero",
			code: ERROR_CODES.VALIDATION_FAILED,
		});
	}

	const factor = 10 ** decimals;
	const scaledRaw = amount * factor;
	const scaled =
		rounding === "ceil" ? Math.ceil(scaledRaw) : Math.floor(scaledRaw);
	if (scaled <= 0) {
		throw new HttpError({
			statusCode: 400,
			message: "Amount must be greater than zero",
			code: ERROR_CODES.VALIDATION_FAILED,
		});
	}

	return BigInt(scaled);
}

function fromBaseUnits(value: bigint, decimals: number): number {
	const factor = 10 ** decimals;
	return Number(value) / factor;
}

function calculatePrices({
	inputAmount,
	outputAmount,
}: {
	inputAmount: number;
	outputAmount: number;
}): {
	pricePerInputToken?: number;
	pricePerOutputToken?: number;
} {
	const pricePerInputToken =
		inputAmount > 0
			? Number((outputAmount / inputAmount).toFixed(9))
			: undefined;
	const pricePerOutputToken =
		outputAmount > 0
			? Number((inputAmount / outputAmount).toFixed(9))
			: undefined;

	return { pricePerInputToken, pricePerOutputToken };
}

const BALANCE_EPSILON = 1e-9;

async function getTokenBalance(
	owner: PublicKey,
	mintAddress: string,
	decimals: number,
): Promise<number> {
	if (mintAddress === SOL_MINT) {
		const lamports = await connection.getBalance(owner);
		return Number(
			fromBaseUnits(BigInt(lamports), SOL_DECIMALS).toFixed(
				Math.min(decimals, 9),
			),
		);
	}

	try {
		const associatedAddress = getAssociatedTokenAddressSync(
			new PublicKey(mintAddress),
			owner,
		);
		const account = await getAccount(connection, associatedAddress);
		return Number(
			fromBaseUnits(account.amount, decimals).toFixed(
				Math.min(decimals, 9),
			),
		);
	} catch (error) {
		if (
			error instanceof TokenAccountNotFoundError ||
			error instanceof TokenInvalidAccountOwnerError
		) {
			return 0;
		}

		throw new HttpError({
			statusCode: 500,
			message: "Failed to read token balance",
			code: ERROR_CODES.INTERNAL_SERVER_ERROR,
			originalError: error,
		});
	}
}

async function ensureSufficientBalance({
	owner,
	mintAddress,
	decimals,
	requiredAmount,
	tokenSymbol,
}: {
	owner: PublicKey;
	mintAddress: string;
	decimals: number;
	requiredAmount: number;
	tokenSymbol: string;
}): Promise<void> {
	const balance = await getTokenBalance(owner, mintAddress, decimals);
	if (balance + BALANCE_EPSILON < requiredAmount) {
		const readableToken =
			tokenSymbol && tokenSymbol.length <= 10
				? tokenSymbol.toUpperCase()
				: "token";

		throw new HttpError({
			statusCode: 400,
			message: `Insufficient ${readableToken} balance for this trade`,
			code: ERROR_CODES.INSUFFICIENT_BALANCE,
			details: {
				token: tokenSymbol,
				requiredAmount,
				availableAmount: balance,
			},
		});
	}
}

export async function executeTokenSwap({
	inputToken,
	outputToken,
	amount,
	userPrivateKey,
	dryRun,
	mode,
	slippageBps = 50,
}: ExecuteTokenSwapParams): Promise<ExecuteTokenSwapResult> {
	try {
		const signer = parseKeypairFromString(userPrivateKey);
		const inputMint = resolveMintAddress(inputToken);
		const outputMint = resolveMintAddress(outputToken);

		if (inputMint === outputMint) {
			throw new HttpError({
				statusCode: 400,
				message: "Input and output tokens must differ",
				code: ERROR_CODES.SAME_TOKENS_SWAP,
			});
		}

		const [inputDecimals, outputDecimals] = await Promise.all([
			getTokenDecimals(inputMint),
			getTokenDecimals(outputMint),
		]);

		const quoteAmount =
			mode === "ExactIn"
				? toBaseUnits(amount, inputDecimals, "floor")
				: toBaseUnits(amount, outputDecimals, "ceil");

		const params = new URLSearchParams({
			inputMint,
			outputMint,
			amount: quoteAmount.toString(),
			slippageBps: slippageBps.toString(),
			swapMode: mode,
		});

		let quoteResponse;
		try {
			quoteResponse = await fetch(
				`https://lite-api.jup.ag/swap/v1/quote?${params.toString()}`,
			);
		} catch (error) {
			throw new HttpError({
				statusCode: 502,
				message: "Unable to reach swap quote service",
				code: ERROR_CODES.SWAP_QUOTE_FAILED,
				originalError: error,
			});
		}

		if (!quoteResponse.ok) {
			throw new HttpError({
				statusCode:
					quoteResponse.status >= 500 ? 502 : quoteResponse.status,
				message: "Failed to fetch Jupiter quote",
				code: ERROR_CODES.SWAP_QUOTE_FAILED,
			});
		}

		const quoteJson: any = await quoteResponse.json();

		if (
			!Array.isArray(quoteJson.routePlan) ||
			quoteJson.routePlan.length === 0
		) {
			throw new HttpError({
				statusCode: 404,
				message: "No swap route available for provided pair",
				code: ERROR_CODES.SWAP_ROUTE_UNAVAILABLE,
			});
		}

		const rawInputAmount = quoteJson.inAmount
			? BigInt(quoteJson.inAmount)
			: undefined;
		const rawOutputAmount = quoteJson.outAmount
			? BigInt(quoteJson.outAmount)
			: undefined;

		if (!rawInputAmount || !rawOutputAmount) {
			throw new HttpError({
				statusCode: 404,
				message: "Incomplete quote information returned by Jupiter",
				code: ERROR_CODES.SWAP_ROUTE_UNAVAILABLE,
			});
		}

		const inputAmountDecimal = Number(
			fromBaseUnits(rawInputAmount, inputDecimals).toFixed(9),
		);
		const outputAmountDecimal = Number(
			fromBaseUnits(rawOutputAmount, outputDecimals).toFixed(9),
		);

		let requiredInputAmount = inputAmountDecimal;
		if (mode === "ExactOut") {
			const threshold = quoteJson.otherAmountThreshold
				? BigInt(quoteJson.otherAmountThreshold)
				: undefined;

			requiredInputAmount = threshold
				? Number(fromBaseUnits(threshold, inputDecimals).toFixed(9))
				: Number(
						(
							inputAmountDecimal *
							(1 + slippageBps / 10_000)
						).toFixed(9),
					);
		}

		await ensureSufficientBalance({
			owner: signer.publicKey,
			mintAddress: inputMint,
			decimals: inputDecimals,
			requiredAmount: requiredInputAmount,
			tokenSymbol: inputToken,
		});

		const prices = calculatePrices({
			inputAmount: inputAmountDecimal,
			outputAmount: outputAmountDecimal,
		});

		let swapResponse;
		try {
			swapResponse = await fetch("https://lite-api.jup.ag/swap/v1/swap", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					quoteResponse: quoteJson,
					userPublicKey: signer.publicKey.toBase58(),
					wrapAndUnwrapSol: true,
				}),
			});
		} catch (error) {
			throw new HttpError({
				statusCode: 502,
				message: "Unable to create swap transaction",
				code: ERROR_CODES.SWAP_TRANSACTION_FAILED,
				originalError: error,
			});
		}

		if (!swapResponse.ok) {
			throw new HttpError({
				statusCode:
					swapResponse.status >= 500 ? 502 : swapResponse.status,
				message: "Failed to create swap transaction",
				code: ERROR_CODES.SWAP_TRANSACTION_FAILED,
			});
		}

		const swapJson: any = await swapResponse.json();
		if (!swapJson?.swapTransaction) {
			throw new HttpError({
				statusCode: 502,
				message: "Swap transaction payload is missing",
				code: ERROR_CODES.SWAP_TRANSACTION_FAILED,
			});
		}

		const swapTransactionBuf = Buffer.from(
			swapJson.swapTransaction,
			"base64",
		);
		const transaction =
			VersionedTransaction.deserialize(swapTransactionBuf);
		transaction.sign([signer]);

		if (dryRun) {
			const simulation = await connection.simulateTransaction(
				transaction,
				{
					replaceRecentBlockhash: true,
					sigVerify: false,
				},
			);

			return {
				txHash: "SIMULATED",
				simulated: simulation.value,
				inputAmount: inputAmountDecimal,
				outputAmount: outputAmountDecimal,
				pricePerInputToken: prices.pricePerInputToken,
				pricePerOutputToken: prices.pricePerOutputToken,
			};
		}

		const rawTx = transaction.serialize();
		let signature: string;
		try {
			signature = await connection.sendRawTransaction(rawTx, {
				skipPreflight: false,
			});
		} catch (error) {
			throw new HttpError({
				statusCode: 502,
				message: "Failed to submit swap transaction",
				code: ERROR_CODES.SWAP_TRANSACTION_FAILED,
				originalError: error,
			});
		}

		try {
			if (swapJson.recentBlockhash && swapJson.lastValidBlockHeight) {
				await connection.confirmTransaction(
					{
						signature,
						blockhash: swapJson.recentBlockhash,
						lastValidBlockHeight: swapJson.lastValidBlockHeight,
					},
					"confirmed",
				);
			} else {
				await connection.confirmTransaction(signature, "confirmed");
			}
		} catch (error) {
			throw new HttpError({
				statusCode: 502,
				message: "Failed to confirm swap transaction",
				code: ERROR_CODES.SWAP_TRANSACTION_FAILED,
				originalError: error,
			});
		}

		return {
			txHash: signature,
			inputAmount: inputAmountDecimal,
			outputAmount: outputAmountDecimal,
			pricePerInputToken: prices.pricePerInputToken,
			pricePerOutputToken: prices.pricePerOutputToken,
		};
	} catch (error) {
		if (error instanceof HttpError) {
			throw error;
		}

		throw new HttpError({
			statusCode: 500,
			message: "Failed to execute token swap",
			code: ERROR_CODES.INTERNAL_SERVER_ERROR,
			originalError: error,
		});
	}
}
