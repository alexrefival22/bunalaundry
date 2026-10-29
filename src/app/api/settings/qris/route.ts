import { randomUUID } from "crypto";
import { mkdir, unlink, writeFile } from "fs/promises";
import { ApiError, assertSameOrigin, getIp, handle, ok, requireApiUser } from "@/lib/api";
import { writeAudit } from "@/lib/audit";
import { extensionForMime, sniffImageExtension } from "@/lib/image-upload";
import { getSettings, saveSettings } from "@/lib/settings";
import { removeUploadFile, uploadDir, uploadFilePath } from "@/lib/upload-paths";

const QRIS_URL_PREFIX = "/api/qris/";
const QRIS_NAME_PATTERN = /^qris-[A-Za-z0-9-]+\.(png|jpg|webp)$/;
const MAX_BYTES = 2 * 1024 * 1024;

/**
 * Hapus file QRIS lama bila memang hasil unggahan sendiri (cegah path traversal).
 */
async function removePreviousQris(url: string): Promise<void> {
  if (!url?.startsWith(QRIS_URL_PREFIX)) return;
  const name = url.slice(QRIS_URL_PREFIX.length);
  if (!QRIS_NAME_PATTERN.test(name)) return;
  await removeUploadFile(name);
}

async function auditQrisChange(user: Awaited<ReturnType<typeof requireApiUser>>, request: Request) {
  await writeAudit({
    user,
    action: "SETTINGS_UPDATE",
    entity: "Setting",
    after: { keys: ["qris.imageUrl"] },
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
      throw new ApiError(400, "Permintaan harus berupa form data dengan file QRIS.");
    }

    const value = form.get("file");
    if (typeof value === "string" || !value) {
      throw new ApiError(400, "File QRIS tidak ditemukan.");
    }
    const file = value as File;
    if (file.size === 0) throw new ApiError(400, "File QRIS kosong.");
    if (file.size > MAX_BYTES) throw new ApiError(413, "Ukuran gambar QRIS maksimal 2 MB.");

    const declaredExt = extensionForMime(file.type);
    if (!declaredExt) throw new ApiError(415, "Format QRIS harus PNG, JPEG, atau WebP.");

    const bytes = new Uint8Array(await file.arrayBuffer());
    const sniffed = sniffImageExtension(bytes);
    if (!sniffed) throw new ApiError(415, "Isi file bukan gambar PNG/JPEG/WebP yang valid.");
    if (sniffed !== declaredExt) throw new ApiError(415, "Tipe file tidak cocok dengan isi gambar.");
    const ext = sniffed;

    const previous = await getSettings().catch(() => null);
    const name = `qris-${Date.now()}-${randomUUID().slice(0, 8)}.${ext}`;

    const dir = uploadDir();
    await mkdir(dir, { recursive: true });
    const filePath = uploadFilePath(dir, name);
    await writeFile(filePath, Buffer.from(bytes));

    try {
      await saveSettings({ "qris.imageUrl": `${QRIS_URL_PREFIX}${name}` });
    } catch {
      await unlink(filePath).catch(() => undefined);
      throw new ApiError(500, "Gagal menyimpan gambar QRIS. Silakan coba lagi.");
    }

    if (previous?.qrisImage) await removePreviousQris(previous.qrisImage);

    await auditQrisChange(user, request);
    return ok({ settings: await getSettings() });
  });
}

export async function DELETE(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("settings.manage");
    assertSameOrigin(request);

    const previous = await getSettings().catch(() => null);
    if (previous?.qrisImage) await removePreviousQris(previous.qrisImage);
    await saveSettings({ "qris.imageUrl": "", "qris.enabled": "false" });

    await auditQrisChange(user, request);
    return ok({ settings: await getSettings() });
  });
}