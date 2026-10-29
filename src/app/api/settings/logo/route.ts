import { randomUUID } from "crypto";
import { mkdir, unlink, writeFile } from "fs/promises";
import { ApiError, assertSameOrigin, getIp, handle, ok, requireApiUser } from "@/lib/api";
import { writeAudit } from "@/lib/audit";
import { getSettings, saveSettings } from "@/lib/settings";
import { removeUploadFile, uploadDir, uploadFilePath } from "@/lib/upload-paths";

const LOGO_URL_PREFIX = "/api/logo/";
const LOGO_NAME_PATTERN = /^logo-[A-Za-z0-9-]+\.(png|jpg|webp)$/;
const MAX_BYTES = 2 * 1024 * 1024;

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** Hapus file logo lama bila memang hasil unggahan sendiri. */
async function removePreviousLogo(url: string): Promise<void> {
  if (!url?.startsWith(LOGO_URL_PREFIX)) return;
  const name = url.slice(LOGO_URL_PREFIX.length);
  if (!LOGO_NAME_PATTERN.test(name)) return;
  await removeUploadFile(name);
}

async function auditLogoChange(user: Awaited<ReturnType<typeof requireApiUser>>, request: Request) {
  await writeAudit({
    user,
    action: "SETTINGS_UPDATE",
    entity: "Setting",
    after: { keys: ["business.logoUrl"] },
    ip: getIp(request),
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("settings.manage");
    assertSameOrigin(request);

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new ApiError(400, "Permintaan harus berupa form data dengan file logo.");
    }

    const value = form.get("file");
    if (typeof value === "string" || !value) {
      throw new ApiError(400, "File logo tidak ditemukan.");
    }
    const file = value as File;
    if (file.size === 0) throw new ApiError(400, "File logo kosong.");
    if (file.size > MAX_BYTES) throw new ApiError(413, "Ukuran logo maksimal 2 MB.");
    const ext = EXTENSION_BY_MIME[file.type];
    if (!ext) throw new ApiError(415, "Format logo harus PNG, JPEG, atau WebP.");

    const previous = await getSettings().catch(() => null);
    const name = `logo-${Date.now()}-${randomUUID().slice(0, 8)}.${ext}`;

    const dir = uploadDir();
    await mkdir(dir, { recursive: true });
    const filePath = uploadFilePath(dir, name);
    await writeFile(filePath, Buffer.from(await file.arrayBuffer()));

    try {
      await saveSettings({
        "business.logoUrl": `${LOGO_URL_PREFIX}${name}`,
        "invoice.logoEnabled": "true",
      });
    } catch {
      await unlink(filePath).catch(() => undefined);
      throw new ApiError(500, "Gagal menyimpan logo. Silakan coba lagi.");
    }

    if (previous?.logoUrl) await removePreviousLogo(previous.logoUrl);

    await auditLogoChange(user, request);
    return ok({ settings: await getSettings() });
  });
}

export async function DELETE(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("settings.manage");
    assertSameOrigin(request);

    const previous = await getSettings().catch(() => null);
    if (previous?.logoUrl) await removePreviousLogo(previous.logoUrl);
    await saveSettings({ "business.logoUrl": "", "invoice.logoEnabled": "false" });

    await auditLogoChange(user, request);
    return ok({ settings: await getSettings() });
  });
}