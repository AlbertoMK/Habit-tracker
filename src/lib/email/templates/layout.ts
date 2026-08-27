/**
 * Shared HTML-email layout helpers.
 *
 * Email clients only support a limited, inline-styled subset of HTML/CSS, so we wrap every
 * message in a simple, table-free centered container with inline styles. Kept dependency-free
 * and pure so templates stay unit-testable.
 */

/** Max content width; comfortable on desktop and mobile mail clients. */
const CONTENT_MAX_WIDTH = 600;
const BACKGROUND_COLOR = "#f3f4f6";
const CARD_COLOR = "#ffffff";
const TEXT_COLOR = "#111827";
const FONT_FAMILY =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** Escapes the five HTML-significant characters so untrusted text is safe in a body. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Wraps inner body HTML in a full, standalone email document with a centered card. `title` is
 * used for the document <title> and should be plain text (it is escaped here).
 */
export function wrapEmail(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:${BACKGROUND_COLOR};">
  <div style="max-width:${CONTENT_MAX_WIDTH}px;margin:0 auto;padding:24px 16px;font-family:${FONT_FAMILY};color:${TEXT_COLOR};">
    <div style="background:${CARD_COLOR};border-radius:16px;padding:24px;box-shadow:0 1px 3px rgba(0,0,0,0.08);">
      ${bodyHtml}
    </div>
    <p style="text-align:center;color:#9ca3af;font-size:12px;margin:16px 0 0;">Habit Tracker · enviado automáticamente</p>
  </div>
</body>
</html>`;
}
