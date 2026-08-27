/**
 * Centralized email transport (requirement 4.4).
 *
 * Emails are sent via Gmail SMTP using a Gmail **App Password** (not the account password).
 * Credentials are read exclusively from environment variables so they are never hardcoded in
 * the source tree or baked into the Docker image.
 *
 * ┌────────────────────────── REQUIRED ENVIRONMENT VARIABLES ──────────────────────────┐
 * │ GMAIL_USER          The full Gmail address that sends the mail, e.g.                │
 * │                     "my.tracker@gmail.com". Also used as the default "From".        │
 * │ GMAIL_APP_PASSWORD  A 16-character Gmail App Password generated at                  │
 * │                     https://myaccount.google.com/apppasswords (requires 2FA).       │
 * │                     NOT the normal Google account password.                         │
 * └─────────────────────────────────────────────────────────────────────────────────────┘
 *
 * These MUST be provided to the container (Dockerfile / docker-compose `environment:` or an
 * `env_file`). When they are absent, the transport is treated as "not configured": sending is
 * skipped and logged as a warning — it never throws an uncaught exception that would break the
 * calling endpoint (requirement: fail in a controlled, visible way).
 */
import nodemailer, { type Transporter } from "nodemailer";
import { logger } from "../logger";

/** Gmail's SMTP endpoint. Port 465 + implicit TLS is the recommended Gmail configuration. */
const GMAIL_SMTP_HOST = "smtp.gmail.com";
const GMAIL_SMTP_PORT = 465;
const GMAIL_SMTP_SECURE = true;

/** Names of the required env vars, exported so callers/docs can reference them consistently. */
export const EMAIL_ENV_VARS = {
  user: "GMAIL_USER",
  appPassword: "GMAIL_APP_PASSWORD",
} as const;

export interface EmailMessage {
  /** Destination address. */
  to: string;
  subject: string;
  /** Rendered HTML body. */
  html: string;
}

/** Outcome of an attempt to send an email. Never throws to the caller. */
export type SendEmailResult =
  | { ok: true; messageId: string }
  | { ok: false; reason: "not_configured" | "send_failed"; error: string };

interface GmailCredentials {
  user: string;
  appPassword: string;
}

/**
 * Reads and validates the Gmail credentials from the environment. Returns null (and logs a
 * warning) when either variable is missing, so callers can fail gracefully.
 */
function readCredentials(): GmailCredentials | null {
  const user = process.env[EMAIL_ENV_VARS.user]?.trim();
  const appPassword = process.env[EMAIL_ENV_VARS.appPassword]?.trim();
  if (!user || !appPassword) {
    logger.warn("email.not_configured", {
      message: `Email disabled: set ${EMAIL_ENV_VARS.user} and ${EMAIL_ENV_VARS.appPassword} to enable SMTP sending`,
      hasUser: Boolean(user),
      hasAppPassword: Boolean(appPassword),
    });
    return null;
  }
  return { user, appPassword };
}

// The transporter is created lazily and cached so we reuse a single SMTP connection pool.
let cachedTransporter: Transporter | null = null;
let cachedForUser: string | null = null;

/**
 * Returns a cached nodemailer transporter, or null when credentials are not configured.
 * The cache is keyed by user so a credential change (e.g. in tests) rebuilds the transport.
 */
function getTransporter(): Transporter | null {
  const credentials = readCredentials();
  if (!credentials) return null;
  if (cachedTransporter && cachedForUser === credentials.user) {
    return cachedTransporter;
  }
  cachedTransporter = nodemailer.createTransport({
    host: GMAIL_SMTP_HOST,
    port: GMAIL_SMTP_PORT,
    secure: GMAIL_SMTP_SECURE,
    auth: { user: credentials.user, pass: credentials.appPassword },
  });
  cachedForUser = credentials.user;
  return cachedTransporter;
}

/**
 * Sends an email through Gmail SMTP. Returns a discriminated result instead of throwing:
 *  - `not_configured` when the env vars are missing (logged as a warning),
 *  - `send_failed`     when SMTP rejects/errors (logged as an error with the detail),
 *  - `ok`              with the provider message id on success.
 */
export async function sendEmail(message: EmailMessage): Promise<SendEmailResult> {
  const transporter = getTransporter();
  if (!transporter) {
    return {
      ok: false,
      reason: "not_configured",
      error: `Missing ${EMAIL_ENV_VARS.user} / ${EMAIL_ENV_VARS.appPassword}`,
    };
  }

  const from = process.env[EMAIL_ENV_VARS.user]?.trim();
  try {
    const info = await transporter.sendMail({
      from,
      to: message.to,
      subject: message.subject,
      html: message.html,
    });
    logger.info("email.sent", { to: message.to, subject: message.subject, messageId: info.messageId });
    return { ok: true, messageId: info.messageId };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown SMTP error";
    logger.error("email.send_failed", { to: message.to, subject: message.subject, error: detail });
    return { ok: false, reason: "send_failed", error: detail };
  }
}
