/**
 * Minimal structured logger (requirement 9.3).
 *
 * Emits single-line JSON so container logs (`docker logs`) stay greppable. Kept
 * dependency-free; levels map to the matching `console` method. Context objects
 * carry the operation and affected entity so failures are easy to diagnose.
 */
type LogLevel = "info" | "warn" | "error";

type LogContext = Record<string, unknown>;

function emit(level: LogLevel, message: string, context?: LogContext): void {
  const entry = {
    level,
    message,
    ...context,
    timestamp: new Date().toISOString(),
  };
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export const logger = {
  info: (message: string, context?: LogContext) => emit("info", message, context),
  warn: (message: string, context?: LogContext) => emit("warn", message, context),
  error: (message: string, context?: LogContext) => emit("error", message, context),
};
