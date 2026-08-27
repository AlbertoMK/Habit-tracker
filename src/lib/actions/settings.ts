"use server";

/**
 * Server Action for user settings (requirement 8bis.1 + 4.1): theme, palette colours and the
 * notification email. Persisted to the single-row settings table. The live theme/palette swap
 * in the browser is handled by ThemeProvider (localStorage + CSS vars); this action is the
 * durable server-side source of truth used by email reports (later phase) and hydration.
 */
import { revalidatePath } from "next/cache";
import {
  updateSettings,
  type UpdateSettingsInput,
} from "@/lib/db/repositories/settings";
import { logger } from "@/lib/logger";
import { toErrorMessage } from "./helpers";
import type { FormState } from "./types";

export async function updateSettingsAction(
  _prevState: FormState,
  form: FormData,
): Promise<FormState> {
  try {
    const input: UpdateSettingsInput = {};

    const theme = form.get("theme");
    if (theme === "light" || theme === "dark") input.theme = theme;

    const accent = form.get("accentColor");
    if (typeof accent === "string" && accent.trim()) input.accentColor = accent.trim();

    const secondary = form.get("secondaryColor");
    if (typeof secondary === "string" && secondary.trim()) input.secondaryColor = secondary.trim();

    const danger = form.get("dangerColor");
    if (typeof danger === "string" && danger.trim()) input.dangerColor = danger.trim();

    // Email: empty string clears it (null); a non-empty value is validated by the repository.
    const email = form.get("notificationEmail");
    if (typeof email === "string") {
      input.notificationEmail = email.trim().length > 0 ? email.trim() : null;
    }

    await updateSettings(input);
    logger.info("settings.updated", { theme: input.theme, hasEmail: input.notificationEmail != null });
    revalidatePath("/ajustes");
    return { status: "success", message: "Ajustes guardados" };
  } catch (error) {
    logger.error("settings.update_failed", { error: toErrorMessage(error, "unknown") });
    return { status: "error", message: toErrorMessage(error, "No se pudieron guardar los ajustes") };
  }
}
