import {
	createLogger,
	format,
	transports,
	addColors,
	type Logger,
} from "winston";
import "winston-daily-rotate-file";
import * as path from "node:path";

const rootDir = path.join(__dirname, "..", "..");

const errorLogFilePath = path.join(rootDir, "logs", "errors-%DATE%.log");
const infoLogFilePath = path.join(rootDir, "logs", "info-%DATE%.log");

const timestampFormat = format.timestamp({
	format: "YYYY-MM-DD HH:mm:ss",
});
const metadataFormat = format.metadata({
	fillExcept: ["message", "level", "timestamp", "stack"],
});

addColors({
	info: "cyan",
	error: "red bold",
	warn: "yellow",
	debug: "bold blue yellowBG",
});

const consoleFormat = format.combine(
	timestampFormat,
	format((info) => ({
		...info,
		level: info.level.toUpperCase(),
	}))(),
	metadataFormat,
	format.errors({ stack: true }),
	format.colorize({ all: true }),
	format.printf(({ timestamp, level, message, stack, metadata }) => {
		// @ts-expect-error
		const { label, ...otherMeta } = metadata || {};
		const metaStr = Object.keys(otherMeta || []).length
			? ` ${JSON.stringify(otherMeta)}`
			: "";
		const labelString = label ? ` -> ${label}` : "";
		const msg = message + (stack ? `\n${stack}` : "");
		return `${timestamp} | [ ${level}${labelString} ]: ${msg}${metaStr ? `: ${metaStr}` : ""}`;
	}),
);

const fileFormat = format.combine(
	format.simple(),
	timestampFormat,
	metadataFormat,
	format.errors({ stack: true }),
	format.printf(({ timestamp, level, message, stack, metadata }) => {
		// @ts-expect-error
		const { label, ...otherMeta } = metadata || {};
		const metaStr = Object.keys(otherMeta || []).length
			? ` ${JSON.stringify(otherMeta)}`
			: "";
		const msg = message + (stack ? `\n${stack}` : "");
		const labelString = label ? ` -> ${label}` : "";
		return `${timestamp} | [ ${level}${labelString} ]: ${msg}${metaStr ? `: ${metaStr}` : ""}`;
	}),
);

const rotateOptions = {
	datePattern: "YYYY-MM-DD",
	zippedArchive: true,
	maxSize: "20m",
	maxFiles: "14d",
};

const logger: Logger = createLogger({
	transports: [
		new transports.DailyRotateFile({
			filename: infoLogFilePath,
			format: fileFormat,
			...rotateOptions,
		}),
		new transports.DailyRotateFile({
			filename: errorLogFilePath,
			format: fileFormat,
			level: "error",
			...rotateOptions,
		}),
		new transports.Console({ format: consoleFormat, level: "silly" }),
	],
});

export default logger;
