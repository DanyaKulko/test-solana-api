import dotenv from "dotenv";
dotenv.config();

interface IConfig {
	SOLANA_RPC_URL: string;
	PORT: number;
}

export default {
	SOLANA_RPC_URL:
		process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
	PORT: Number(process.env.PORT) || 3000,
} as const satisfies IConfig;
