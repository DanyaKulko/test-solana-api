export const getPnlByUserIdSchema = {
	params: {
		type: "object",
		properties: { user_id: { type: "integer" } },
		required: ["user_id"],
	},
};
