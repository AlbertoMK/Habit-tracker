import { Text } from "@/components/ui/Text";
import { SettingsForm } from "@/components/habit/SettingsForm";
import { getCurrentSettings } from "@/lib/server/data";

export const dynamic = "force-dynamic";

/** Settings view (requirement 8bis.1 + 4.1): theme, palette and notification email. */
export default async function AjustesPage() {
  const settings = await getCurrentSettings();
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-lg">
      <Text variant="heading">Ajustes</Text>
      <SettingsForm settings={settings} />
    </div>
  );
}
