import type { RouteGenericInterface } from "fastify";
import type { Implements } from "../../types/common";

export type TradeBuyRequest = Implements<
	RouteGenericInterface,
	{
		Body: {
			user_id: number;
			token: string;
			amount: number;
			settlement_token?: string;
			user_private_key: string;
			dry_run?: boolean;
		};
	}
>;

export type TradeSellRequest = Implements<
	RouteGenericInterface,
	{
		Body: {
			user_id: number;
			token: string;
			amount: number;
			settlement_token?: string;
			user_private_key: string;
			dry_run?: boolean;
		};
	}
>;
