import { randomUUID } from "crypto";
import { mkdir, unlink, writeFile } from "fs/promises";
import { ApiError, assertSameOrigin, getIp, handle, ok, requireApiUser } from "@/lib/api";
import { writeAudit } from "@/lib/audit";
import { getSettings, saveSettings } from "@/lib/settings";
import { removeUploadFile, uploadDir, uploadFilePath } from "@/lib/upload-paths";

const HERO_URL_PREFIX = "/api/hero/";
const HERO_NAME_PATTERN = /^hero-[A-Za-z0-9-]+\.(png|jpg|webp)$/;
const MAX_BYTES = 3 * 1024 * 1024;

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** Hapus file hero lama bila memang hasil unggahan sendiri. */
async function removePreviousHero(url: string): Promise<void> {
  if (!url?.startsWith(HERO_URL_PREFIX)) return;
  const name = url.slice(HERO_URL_PREFIX.length);
  if (!HERO_NAME_PATTERN.test(name)) return;
  await removeUploadFile(name);
}

async function auditHeroChange(user: Awaited<ReturnType<typeof requireApiUser>>, request: Request) {
  await writeAudit({
    user,
    action: "SETTINGS_UPDATE",
    entity: "Setting",
    after: { keys: ["business.heroImage"] },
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
      throw new ApiError(400, "Permintaan harus berupa form data dengan file gambar hero.");
    }

    const value = form.get("file");
    if (typeof value === "string" || !value) {
      throw new ApiError(400, "File gambar hero tidak ditemukan.");
    }
    const file = value as File;
    if (file.size === 0) throw new ApiError(400, "File gambar hero kosong.");
    if (file.size > MAX_BYTES) throw new ApiError(413, "Ukuran gambar hero maksimal 3 MB.");
    const ext = EXTENSION_BY_MIME[file.type];
    if (!ext) throw new ApiError(415, "Format gambar hero harus PNG, JPEG, atau WebP.");

    const previous = await getSettings().catch(() => null);
    const name = `hero-${Date.now()}-${randomUUID().slice(0, 8)}.${ext}`;

    const dir = uploadDir();
    await mkdir(dir, { recursive: true });
    const filePath = uploadFilePath(dir, name);
    await writeFile(filePath, Buffer.from(await file.arrayBuffer()));

    try {
      await saveSettings({ "business.heroImage": `${HERO_URL_PREFIX}${name}` });
    } catch {
      await unlink(filePath).catch(() => undefined);
      throw new ApiError(500, "Gagal menyimpan gambar hero. Silakan coba lagi.");
    }

    if (previous?.heroImage) await removePreviousHero(previous.heroImage);

    await auditHeroChange(user, request);
    return ok({ settings: await getSettings() });
  });
}

export async function DELETE(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("settings.manage");
    assertSameOrigin(request);

    const previous = await getSettings().catch(() => null);
    if (previous?.heroImage) await removePreviousHero(previous.heroImage);
    await saveSettings({ "business.heroImage": "" });

    await auditHeroChange(user, request);
    return ok({ settings: await getSettings() });
  });
}