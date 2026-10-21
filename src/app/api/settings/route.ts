import { assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { writeAudit } from "@/lib/audit";
import { getSettings, saveSettings } from "@/lib/settings";
import { settingsUpdateSchema } from "@/lib/validation";

export async function GET() {
  return handle(async () => {
    await requireApiUser("settings.view");
    return ok({ settings: await getSettings() });
  });
}

/** PATCH menerima map key/value datar; key tak dikenal diabaikan saveSettings. */
export async function PATCH(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("settings.manage");
    assertSameOrigin(request);
    const body = await parseBody(request, settingsUpdateSchema);

    const patch: Record<string, string> = {};
    for (const [key, value] of Object.entries(body.values)) {
      patch[key] = typeof value === "string" ? value : String(value);
    }

    await saveSettings(patch);
    await writeAudit({
      user,
      action: "SETTINGS_UPDATE",
      entity: "Setting",
      after: { keys: Object.keys(patch) },
      ip: getIp(request),
    });

    return ok({ settings: await getSettings() });
  });
}
