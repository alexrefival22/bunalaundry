# Kontrak API dari kode

Audit dasar: main 56b22274d3f07700c52a355a2a424bc8d4067f64. Cuplikan handler di bagian bawah adalah arsip audit dasar; kontrak tambahan versi 2.1 dijelaskan di bawah. Endpoint me sebelumnya sudah dideploy dan diuji pada staging tanggal 3 November 2026; produksi tidak diubah. Build staging untuk lima file pendukung notifikasi pembayaran sedang berlangsung saat pembaruan ini; jangan menganggap kontrak baru sudah aktif di server sampai hasil deployment terkonfirmasi pada TEST-REPORT.

## Kontrak aplikasi 2.1

Nama aplikasi BunaLaundry App, konfigurasi 2.1.0/code 4. Semua fitur berikut tetap memakai permission server existing dan tidak memerlukan migrasi skema database.

|Alur|Request mobile|Respons/perilaku|
|---|---|---|
|Pilih pelanggan Kasir|GET /api/customers?status=active&pageSize=5&page=…&q=…|rows/pageCount; pencarian di server, maksimal 5 opsi, hasil lama diabaikan saat pencarian berubah|
|Tambah pelanggan Menu|POST /api/customers|customerSchema: name wajib 2–120, phone opsional maks24, email maks160, address maks400, notes maks500; active true; memerlukan customers.manage|
|Pesanan dan diskon|POST /api/orders|discountType PERCENT/FIXED/null, discountValue bilangan bulat, discountReason maks200; kalkulasi/validasi diskon server tetap menentukan nominal akhir|
|WhatsApp pesanan baru|sendNotification pada POST /api/orders|Checklist independen dari notifikasi uang muka; respons notification|
|WhatsApp uang muka|advancePayment.sendNotification pada POST /api/orders|Opsional/default false untuk kompatibilitas pemanggil lama; hanya saat ada pembayaran; respons paymentNotification terpisah|
|WhatsApp pembayaran|sendNotification pada POST /api/orders/[id]/payments|Opsional/default false; respons order, receiptNo, notification; refund tidak dikirim sebagai PAYMENT_RECEIVED|
|Terbitkan invoice|POST /api/orders/[id]/invoice dengan sendNotification|Checklist menentukan notifikasi saat terbit, respons notification|
|Kirim ulang invoice|POST /api/invoices/[id]/send setelah checklist/aksi eksplisit|Memakai endpoint kirim ulang existing dan menampilkan hasil notifikasi|
|Ubah status|PATCH /api/orders/[id]/status dengan status, note, notify|Dropdown hanya menampilkan transisi yang diizinkan role; template notifikasi status tersedia untuk READY, DELIVERING, COMPLETED sesuai pengaturan|
|Ekspor PDF invoice|GET /api/invoices/[id]/pdf dengan Cookie sesi dan Accept application/pdf|Biner PDF canonical web/snapshot server, bukan menyusun ulang nominal pada mobile|

Pelanggan baru di Kasir dibuat bersama pesanan melalui customerName/customerPhone. Form tambah pelanggan Menu memakai POST terpisah; keduanya tidak dijalankan bersamaan untuk pelanggan yang sama. Pembuatan pelanggan tidak memiliki pemicu WhatsApp pada web/API, sehingga tidak menampilkan checklist pengiriman fiktif.

### Notifikasi bukti pembayaran

PAYMENT_RECEIVED memakai template bawaan baru dengan receipt_no, payment_amount, payment_method, due_amount dan variabel pesanan existing. parseTemplates menggabungkan template tersimpan dengan default sehingga konfigurasi lama tetap mendapatkan template baru. Daftar event/label di constants juga disalin persis ke domain mobile.

Dedupe key: order:{orderId}:PAYMENT_RECEIVED:{receiptNo}. Pembayaran cicilan berbeda mempunyai nomor bukti berbeda sehingga tidak saling meniadakan. Nomor bukti wajib tersedia untuk event ini. Provider gateway mengantrekan notifikasi di dalam transaksi database pembayaran yang sama, tanpa network I/O di transaksi; kegagalan persist antrean membatalkan transaksi. Provider lain berjalan setelah commit; kegagalan notifikasi dikembalikan sebagai hasil FAILED dan tidak menyatakan pembayaran tersimpan sebagai gagal. Pengaturan WhatsApp global tetap dihormati, dan aplikasi membedakan SENT, SIMULATED, antrean, SKIPPED, FAILED serta hasil belum pasti.

### Unduhan PDF

exportInvoicePdf menggunakan expo/fetch dengan cookie sesi dari SecureStore, timeout 30 detik dan redirect:error. Respons 401 membersihkan sesi; respons wajib application/pdf dan berawalan %PDF-. File disimpan di cache privat, lalu dibagikan melalui share sheet dengan MIME application/pdf. Cookie tidak dimasukkan ke URL atau diteruskan ke URL redirect. Belum diuji di perangkat Android nyata.

### Bukti pemeriksaan 2.1

360 tes backend dan 29 mobile lulus; bundel Android berhasil. Fixture browser untuk App aktual memeriksa payload checkout diskon 10% Rp35.000 menjadi Rp31.500, sendNotification false/advancePayment.sendNotification true, status READY, invoice/PDF mock dan tambah pelanggan. Tidak ada transaksi atau pesan WhatsApp nyata dalam pengujian fixture/mocked; pengujian ini tidak menggantikan integrasi perangkat dan staging.

Semua JSON standar memakai `{data}` atau `{error:{message,details}}`; PDF/upload merupakan pengecualian. Sesi cookie buna_session, TTL 7 hari, server memeriksa pengguna aktif dan permission setiap request. Origin guard tetap dipertahankan. Android menyimpan cookie di SecureStore dan mengirim Cookie secara eksplisit. Perilaku Set-Cookie harus diuji di perangkat.

|Endpoint|Method|Permission yang ditemukan|Request schema|Mobile readiness|
|---|---|---|---|---|
|/api/audit|GET|audit.view|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/auth/login|POST|Lihat handler: publik/session/guard khusus|loginSchema|Kontrak tersedia; belum E2E mobile|
|/api/auth/logout|POST|Lihat handler: publik/session/guard khusus|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/auth/me|GET|Lihat handler: publik/session/guard khusus|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/customers/[id]|GET, PATCH, DELETE|customers.view, customers.manage, customers.manage|customerUpdateSchema|Kontrak tersedia; belum E2E mobile|
|/api/customers|GET, POST|customers.view, customers.manage|customerSchema|Kontrak tersedia; belum E2E mobile|
|/api/expenses/[id]|DELETE|expenses.manage|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/expenses|GET, POST|expenses.manage, expenses.manage|expenseSchema|Kontrak tersedia; belum E2E mobile|
|/api/favicon|GET|Lihat handler: publik/session/guard khusus|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/hero/[name]|GET|Lihat handler: publik/session/guard khusus|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/invoices/[id]/pdf|GET|invoices.view|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/invoices/[id]/send|POST|invoices.view|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/invoices|GET|invoices.view|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/logo/[name]|GET|Lihat handler: publik/session/guard khusus|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/notifications/connection|GET|settings.manage|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/notifications|GET|whatsapp.view|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/notifications/test|POST|whatsapp.send|whatsappTestSchema|Kontrak tersedia; belum E2E mobile|
|/api/orders/[id]/cancel|POST|orders.cancel|orderCancelSchema|Kontrak tersedia; belum E2E mobile|
|/api/orders/[id]/invoice|POST|invoices.view|invoiceIssueSchema|Kontrak tersedia; belum E2E mobile|
|/api/orders/[id]/payments|POST|payments.create|paymentSchema|Kontrak tersedia; belum E2E mobile|
|/api/orders/[id]|GET, PATCH, DELETE|orders.view, orders.edit, orders.delete|orderUpdateSchema|Kontrak tersedia; belum E2E mobile|
|/api/orders/[id]/status|PATCH|orders.status|orderStatusSchema|Kontrak tersedia; belum E2E mobile|
|/api/orders|GET, POST|orders.view, orders.create|orderCreateSchema|Kontrak tersedia; belum E2E mobile|
|/api/partner-invoices/[id]/payments|POST|partner.invoice|partnerPaymentSchema|Kontrak tersedia; belum E2E mobile|
|/api/partner-invoices/[id]/pdf|GET|partner.invoice|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/partner-invoices/[id]|GET|partner.invoice|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/partner-invoices/[id]/void|POST|partner.invoice|partnerInvoiceVoidSchema|Kontrak tersedia; belum E2E mobile|
|/api/partner-invoices/billable|GET|partner.invoice|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/partner-invoices|GET, POST|partner.invoice, partner.invoice|partnerInvoiceSchema|Kontrak tersedia; belum E2E mobile|
|/api/partner-ops/dispatch|GET, POST|partner.ops, partner.ops|dispatchSchema|Kontrak tersedia; belum E2E mobile|
|/api/partner-ops/intake/[id]/pdf|GET|partner.ops|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/partner-ops/intake/[id]|GET, PATCH|partner.ops, partner.ops|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/partner-ops/intake|GET, POST|partner.ops, partner.ops|intakeSchema|Kontrak tersedia; belum E2E mobile|
|/api/partner-ops/reconcile|GET, POST|partner.ops, partner.ops|adjustmentSchema|Kontrak tersedia; belum E2E mobile|
|/api/partners/[id]|PATCH|partners.manage|partnerUpdateSchema|Kontrak tersedia; belum E2E mobile|
|/api/partners|GET, POST|partners.view, partners.manage|partnerSchema|Kontrak tersedia; belum E2E mobile|
|/api/payments|GET|payments.create|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/portal/invoices/[id]/pdf|GET|Lihat handler: publik/session/guard khusus|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/qris/[name]|GET|Lihat handler: publik/session/guard khusus|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/qris/info|GET|Lihat handler: publik/session/guard khusus|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/reports/export|GET|reports.export|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/reports|GET|reports.view|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/services/[id]|GET, PATCH, DELETE|services.view, services.manage, services.manage|serviceUpdateSchema|Kontrak tersedia; belum E2E mobile|
|/api/services|GET, POST|services.view, services.manage|serviceSchema|Kontrak tersedia; belum E2E mobile|
|/api/settings/hero|POST, DELETE|settings.manage, settings.manage|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/settings/logo|POST, DELETE|settings.manage, settings.manage|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/settings/qris|POST, DELETE|settings.manage, settings.manage|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/settings|GET, PATCH|settings.view, settings.manage|settingsUpdateSchema|Kontrak tersedia; belum E2E mobile|
|/api/targets/[id]|PATCH, DELETE|targets.manage, targets.manage|targetUpdateSchema|Kontrak tersedia; belum E2E mobile|
|/api/targets|GET, POST|targets.view, targets.manage|revenueTargetSchema|Kontrak tersedia; belum E2E mobile|
|/api/track|GET|Lihat handler: publik/session/guard khusus|Query/path/multipart; lihat handler|Kontrak tersedia; belum E2E mobile|
|/api/treatments/[id]|GET, PATCH, DELETE|services.view, services.manage, services.manage|treatmentUpdateSchema|Kontrak tersedia; belum E2E mobile|
|/api/treatments|GET, POST|services.view, services.manage|treatmentSchema|Kontrak tersedia; belum E2E mobile|
|/api/users/[id]|PATCH|users.manage|userUpdateSchema|Kontrak tersedia; belum E2E mobile|
|/api/users|GET, POST|users.manage, users.manage|userCreateSchema|Kontrak tersedia; belum E2E mobile|

## Detail handler (request, respons, scope dan sumber)

### /api/audit

Sumber `src/app/api/audit/route.ts`

```typescript
import { handle, intParam, ok, requireApiUser } from "@/lib/api";
import { auditSummary, listAuditLogs } from "@/lib/audit";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("audit.view");
    const params = new URL(request.url).searchParams;
    const [result, summary] = await Promise.all([
      listAuditLogs({
        q: params.get("q"),
        entity: params.get("entity"),
        action: params.get("action"),
        page: intParam(params.get("page"), 1, 1),
        pageSize: intParam(params.get("pageSize"), 25, 1, 100),
      }),
      auditSummary(),
    ]);
    return ok({ ...result, summary });
  });
}

```

### /api/auth/login

Sumber `src/app/api/auth/login/route.ts`

```typescript
import type { NextResponse } from "next/server";
import { fail, getIp, handle, ok, parseBody, rateLimit } from "@/lib/api";
import { createSession, homePathForRole } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import {
  clearLoginThrottle,
  evaluateLoginThrottle,
  loginFailureMessage,
  loginLockMessage,
  maybePruneLoginAttempts,
  readLoginThrottleState,
  recordLoginFailure,
} from "@/lib/login-throttle";
import { verifyPassword } from "@/lib/password";
import { loginSchema } from "@/lib/validation";
import type { Role } from "@/lib/constants";

/** 429 with a Retry-After header so browsers and scripts back off correctly. */
function lockedResponse(retryAfterMs: number): NextResponse {
  const response = fail(429, loginLockMessage(retryAfterMs));
  response.headers.set("Retry-After", String(Math.max(1, Math.ceil(retryAfterMs / 1000))));
  return response;
}

export async function POST(request: Request) {
  return handle(async () => {
    const ip = getIp(request);
    // Coarse per-IP guard for malformed traffic; the email + IP throttle below
    // is the actual password-guessing policy.
    rateLimit(`login:${ip ?? "local"}`, 30, 5 * 60_000);

    const body = await parseBody(request, loginSchema);

    const throttle = await readLoginThrottleState(body.email, ip);
    const decision = evaluateLoginThrottle(throttle);

    if (!decision.allowed) {
      await writeAudit({
        action: "LOGIN_LOCKED",
        entity: "User",
        actorName: body.email,
        ip,
        meta: {
          blocked: true,
          failures: decision.failures,
          retryAfterSeconds: Math.ceil(decision.retryAfterMs / 1000),
        },
      });
      return lockedResponse(decision.retryAfterMs);
    }

    const user = await prisma.user.findUnique({ where: { email: body.email } });
    const valid = user ? await verifyPassword(body.password, user.passwordHash) : false;

    if (!user || !valid || !user.active) {
      const reason = !user ? "unknown_email" : !valid ? "bad_password" : "inactive";
      const failure = await recordLoginFailure(body.email, ip);

      await writeAudit({
        action: "LOGIN_FAILED",
        entity: "User",
        entityId: user?.id ?? null,
        actorName: body.email,
        ip,
        meta: {
          reason,
          failures: failure.failures,
          remainingAttempts: failure.remainingAttempts,
        },
      });

      if (failure.lockedNow) {
        await writeAudit({
          action: "LOGIN_LOCKED",
          entity: "User",
          entityId: user?.id ?? null,
          actorName: body.email,
          ip,
          meta: {
            reason,
            failures: failure.failures,
            retryAfterSeconds: Math.ceil(failure.retryAfterMs / 1000),
          },
        });
      }

      void maybePruneLoginAttempts();
      return fail(401, loginFailureMessage(failure.remainingAttempts));
    }

    // A valid password clears the counter for this email + IP pair.
    await clearLoginThrottle(body.email, ip);

    await createSession(user.id, { ip, userAgent: request.headers.get("user-agent") });
    await writeAudit({
      action: "LOGIN",
      entity: "User",
      entityId: user.id,
      actorName: user.name,
      ip,
      meta: { role: user.role },
    });

    return ok({ role: user.role as Role, redirectTo: homePathForRole(user.role) });
  });
}
```

### /api/auth/logout

Sumber `src/app/api/auth/logout/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, ok } from "@/lib/api";
import { destroySession, getCurrentUser } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";

export async function POST(request: Request) {
  return handle(async () => {
    assertSameOrigin(request);
    const user = await getCurrentUser();
    await destroySession();
    if (user) {
      await writeAudit({ user, action: "LOGOUT", entity: "User", entityId: user.id, ip: getIp(request) });
    }
    return ok({ loggedOut: true });
  });
}
```

### /api/auth/me

Sumber `src/app/api/auth/me/route.ts`

```typescript
import { handle, ok, requireApiUser } from "@/lib/api";
import { ROLE_PERMISSIONS } from "@/lib/constants";

export async function GET() {
  return handle(async () => {
    const user = await requireApiUser();
    const response = ok({ ...user, permissions: ROLE_PERMISSIONS[user.role] });
    response.headers.set("Cache-Control", "no-store");
    return response;
  });
}

```

### /api/customers/[id]

Sumber `src/app/api/customers/[id]/route.ts`

```typescript
import { ApiError, assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { deleteCustomer, getCustomer, setCustomerActive, updateCustomer } from "@/lib/customers";
import { customerUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("customers.view");
    const { id } = await ctx.params;
    const customer = await getCustomer(id);
    if (!customer) throw new ApiError(404, "Pelanggan tidak ditemukan.");
    return ok(customer);
  });
}

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("customers.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, customerUpdateSchema);

    // Hanya `active` yang dikirim → perlakukan sebagai toggle status.
    const keys = Object.keys(body).filter((key) => body[key as keyof typeof body] !== undefined);
    if (keys.length === 1 && typeof body.active === "boolean") {
      return ok(await setCustomerActive(id, body.active, user, { ip: getIp(request) }));
    }
    if (keys.length === 0) throw new ApiError(422, "Tidak ada perubahan yang dikirim.");

    return ok(await updateCustomer(id, body, user, { ip: getIp(request) }));
  });
}

export async function DELETE(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("customers.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    return ok(await deleteCustomer(id, user, { ip: getIp(request) }));
  });
}
```

### /api/customers

Sumber `src/app/api/customers/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createCustomer, listCustomers } from "@/lib/customers";
import { customerSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("customers.view");
    const params = new URL(request.url).searchParams;
    const result = await listCustomers({
      q: params.get("q"),
      status: params.get("status"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("customers.manage");
    assertSameOrigin(request);
    const body = await parseBody(request, customerSchema);
    const customer = await createCustomer(body, user, { ip: getIp(request) });
    return ok(customer, 201);
  });
}
```

### /api/expenses/[id]

Sumber `src/app/api/expenses/[id]/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, ok, requireApiUser } from "@/lib/api";
import { deleteExpense } from "@/lib/expenses";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("expenses.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    return ok(await deleteExpense(id, user, { ip: getIp(request) }));
  });
}

```

### /api/expenses

Sumber `src/app/api/expenses/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createExpense, listExpenses } from "@/lib/expenses";
import { expenseSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("expenses.manage");
    const params = new URL(request.url).searchParams;
    const result = await listExpenses({
      q: params.get("q"),
      category: params.get("category"),
      month: params.get("month"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("expenses.manage");
    assertSameOrigin(request);
    const body = await parseBody(request, expenseSchema);
    return ok(await createExpense(body, user, { ip: getIp(request) }), 201);
  });
}

```

### /api/favicon

Sumber `src/app/api/favicon/route.ts`

```typescript
import { readFile, stat } from "fs/promises";
import path from "path";
import { unstable_cache } from "next/cache";
import { faviconLogo } from "@/lib/favicon-data";
import { renderFavicon, uploadedLogoName } from "@/lib/favicon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const icon = unstable_cache(async (logo: string) => {
  const name = uploadedLogoName(logo);
  let bytes: Buffer | undefined;
  if (name) {
    try {
      const file = path.join(process.cwd(), "public", "uploads", name);
      if ((await stat(file)).size <= 2 * 1024 * 1024) bytes = await readFile(file);
    } catch { /* Deleted/unavailable upload: use the bundled fallback. */ }
  }
  return (await renderFavicon(bytes)).toString("base64");
}, ["favicon-png-v1"], { revalidate: 300 });

export async function GET() {
  const logo = await faviconLogo().catch(() => "");
  const data = await icon(logo);
  return new Response(new Uint8Array(Buffer.from(data, "base64")), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=300, must-revalidate", "X-Content-Type-Options": "nosniff" },
  });
}

```

### /api/hero/[name]

Sumber `src/app/api/hero/[name]/route.ts`

```typescript
import { readFile } from "fs/promises";
import path from "path";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
};

const NAME_PATTERN = /^hero-[A-Za-z0-9-]+\.(png|jpg|webp)$/;

/**
 * Serves an uploaded hero image stored under `public/uploads`. Uploaded files
 * are not part of the build-time static manifest, so they are read from disk.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!NAME_PATTERN.test(name)) return new Response(null, { status: 404 });

  const ext = name.slice(name.lastIndexOf(".") + 1);
  const contentType = CONTENT_TYPE_BY_EXT[ext] ?? "application/octet-stream";

  try {
    const buffer = await readFile(path.join(UPLOAD_DIR, name));
    return new Response(buffer, {
      headers: {
        "content-type": contentType,
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
```

### /api/invoices/[id]/pdf

Sumber `src/app/api/invoices/[id]/pdf/route.ts`

```typescript
import { NextResponse } from "next/server";
import { ApiError, handle, requireApiUser } from "@/lib/api";
import { invoicePdfFileName, renderInvoicePdf } from "@/lib/invoice-pdf";
import { getInvoiceView } from "@/lib/invoices";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Unduh invoice sebagai PDF native (bukan hasil print browser).
 * Isi diambil dari snapshot sehingga dokumen lama tetap sama.
 */
export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("invoices.view");
    const { id } = await ctx.params;

    const view = await getInvoiceView(id);
    if (!view) throw new ApiError(404, "Invoice tidak ditemukan.");
    if (!view.snapshot) {
      throw new ApiError(422, "Snapshot invoice tidak terbaca sehingga PDF tidak dapat dibuat.");
    }

    const pdf = await renderInvoicePdf({ snapshot: view.snapshot, live: view.live });
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${invoicePdfFileName(view.invoice.invoiceNo)}"`,
        "cache-control": "no-store",
      },
    });
  });
}

```

### /api/invoices/[id]/send

Sumber `src/app/api/invoices/[id]/send/route.ts`

```typescript
import { ApiError, assertSameOrigin, getIp, handle, ok, requireApiUser } from "@/lib/api";
import { sendInvoiceNotification } from "@/lib/invoices";

type Ctx = { params: Promise<{ id: string }> };

/** Kirim ulang tautan invoice lewat WhatsApp (mode simulasi bila belum dikonfigurasi). */
export async function POST(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("invoices.view");
    assertSameOrigin(request);
    if (user.role === "PARTNER") {
      throw new ApiError(403, "Partner tidak dapat mengirim invoice.");
    }

    const { id } = await ctx.params;
    const result = await sendInvoiceNotification(id, user, { ip: getIp(request) });
    return ok(result);
  });
}

```

### /api/invoices

Sumber `src/app/api/invoices/route.ts`

```typescript
import { ApiError, handle, intParam, ok, requireApiUser } from "@/lib/api";
import { invoiceSummary, listInvoices } from "@/lib/invoices";

/** Daftar invoice (staff). Partner memakai portal partner. */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("invoices.view");
    if (user.role === "PARTNER") {
      throw new ApiError(403, "Gunakan portal partner untuk melihat invoice Anda.");
    }

    const url = new URL(request.url);
    const [result, summary] = await Promise.all([
      listInvoices({
        q: url.searchParams.get("q") ?? undefined,
        month: url.searchParams.get("month") ?? undefined,
        status: url.searchParams.get("status") ?? undefined,
        page: intParam(url.searchParams.get("page"), 1, 1, 100_000),
        pageSize: intParam(url.searchParams.get("pageSize"), 20, 5, 100),
      }),
      invoiceSummary(),
    ]);

    return ok({ ...result, summary });
  });
}

```

### /api/logo/[name]

Sumber `src/app/api/logo/[name]/route.ts`

```typescript
import { readFile } from "fs/promises";
import path from "path";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
};

const NAME_PATTERN = /^logo-[A-Za-z0-9-]+\.(png|jpg|webp)$/;

/**
 * Serves an uploaded logo stored under `public/uploads`. Uploaded files are not
 * part of the build-time static manifest, so they must be read from disk (not
 * served by the `public/` static handler) to work in production `next start`.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!NAME_PATTERN.test(name)) return new Response(null, { status: 404 });

  const ext = name.slice(name.lastIndexOf(".") + 1);
  const contentType = CONTENT_TYPE_BY_EXT[ext] ?? "application/octet-stream";

  try {
    const buffer = await readFile(path.join(UPLOAD_DIR, name));
    return new Response(buffer, {
      headers: {
        "content-type": contentType,
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
```

### /api/notifications/connection

Sumber `src/app/api/notifications/connection/route.ts`

```typescript
import { handle, ok, requireApiUser } from "@/lib/api";
import { gatewayConnection } from "@/lib/whatsapp-gateway";

export async function GET() {
  return handle(async () => {
    await requireApiUser("settings.manage");
    return ok({ state: await gatewayConnection() });
  });
}

```

### /api/notifications

Sumber `src/app/api/notifications/route.ts`

```typescript
import { handle, intParam, ok, requireApiUser } from "@/lib/api";
import { listNotifications, notificationSummary } from "@/lib/notifications";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("whatsapp.view");
    const params = new URL(request.url).searchParams;
    const [result, summary] = await Promise.all([
      listNotifications({
        q: params.get("q"),
        status: params.get("status"),
        event: params.get("event"),
        page: intParam(params.get("page"), 1, 1),
        pageSize: intParam(params.get("pageSize"), 20, 1, 100),
      }),
      notificationSummary(),
    ]);
    return ok({ ...result, summary });
  });
}

```

### /api/notifications/test

Sumber `src/app/api/notifications/test/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, ok, parseBody, rateLimit, requireApiUser } from "@/lib/api";
import { sendWhatsapp } from "@/lib/whatsapp";
import { whatsappTestSchema } from "@/lib/validation";

/** Kirim pesan uji. Tetap menghormati mode simulasi & status aktif di Pengaturan. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("whatsapp.send");
    assertSameOrigin(request);
    rateLimit(`whatsapp-test:${user.id}`, 5, 60_000);
    const body = await parseBody(request, whatsappTestSchema);

    const result = await sendWhatsapp({
      to: body.to,
      message: body.message,
      event: "TEST",
      userId: user.id,
      dedupeKey: `test:${user.id}:${Date.now()}`,
      force: true,
    });

    return ok({ result, ip: getIp(request) });
  });
}

```

### /api/orders/[id]/cancel

Sumber `src/app/api/orders/[id]/cancel/route.ts`

```typescript
import {
  ApiError,
  assertPartnerScope,
  assertSameOrigin,
  getIp,
  handle,
  ok,
  parseBody,
  requireApiUser,
} from "@/lib/api";
import { cancelOrder, getOrder } from "@/lib/orders";
import { orderCancelSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("orders.cancel");
    assertSameOrigin(request);
    const { id } = await ctx.params;

    const existing = await getOrder(id);
    if (!existing) throw new ApiError(404, "Pesanan tidak ditemukan.");
    assertPartnerScope(user, existing.partnerId);

    const body = await parseBody(request, orderCancelSchema);
    return ok(await cancelOrder(id, body.reason, user, { ip: getIp(request) }));
  });
}

```

### /api/orders/[id]/invoice

Sumber `src/app/api/orders/[id]/invoice/route.ts`

```typescript
import {
  ApiError,
  assertPartnerScope,
  assertSameOrigin,
  getIp,
  handle,
  ok,
  parseBody,
  requireApiUser,
} from "@/lib/api";
import { issueInvoice } from "@/lib/invoices";
import { getOrder } from "@/lib/orders";
import { invoiceIssueSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

/** Terbitkan invoice/nota untuk sebuah pesanan (idempoten per pesanan). */
export async function POST(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("invoices.view");
    assertSameOrigin(request);
    if (user.role === "PARTNER") {
      throw new ApiError(403, "Partner tidak dapat menerbitkan invoice.");
    }

    const { id } = await ctx.params;
    const existing = await getOrder(id);
    if (!existing) throw new ApiError(404, "Pesanan tidak ditemukan.");
    assertPartnerScope(user, existing.partnerId);

    const body = await parseBody(request, invoiceIssueSchema);
    const result = await issueInvoice(
      id,
      user,
      { sendNotification: body.sendNotification, notes: body.notes ?? null },
      { ip: getIp(request) },
    );

    return ok(
      {
        invoiceId: result.invoice.id,
        invoiceNo: result.invoice.invoiceNo,
        notification: result.notification,
      },
      201,
    );
  });
}

```

### /api/orders/[id]/payments

Sumber `src/app/api/orders/[id]/payments/route.ts`

```typescript
import {
  ApiError,
  assertPartnerScope,
  assertSameOrigin,
  getIp,
  handle,
  ok,
  parseBody,
  requireApiUser,
} from "@/lib/api";
import { addOrderPayment, getOrder } from "@/lib/orders";
import { paymentSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("payments.create");
    assertSameOrigin(request);
    const { id } = await ctx.params;

    const existing = await getOrder(id);
    if (!existing) throw new ApiError(404, "Pesanan tidak ditemukan.");
    assertPartnerScope(user, existing.partnerId);

    const body = await parseBody(request, paymentSchema);
    return ok(await addOrderPayment(id, body, user, { ip: getIp(request) }), 201);
  });
}

```

### /api/orders/[id]

Sumber `src/app/api/orders/[id]/route.ts`

```typescript
import {
  ApiError,
  assertPartnerScope,
  assertSameOrigin,
  getIp,
  handle,
  ok,
  parseBody,
  requireApiUser,
} from "@/lib/api";
import { getOrder, updateOrder } from "@/lib/orders";
import { deleteOrder } from "@/lib/order-delete";
import { orderUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("orders.view");
    const { id } = await ctx.params;
    const order = await getOrder(id);
    if (!order) throw new ApiError(404, "Pesanan tidak ditemukan.");
    assertPartnerScope(user, order.partnerId);
    return ok(order);
  });
}

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("orders.edit");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const existing = await getOrder(id);
    if (!existing) throw new ApiError(404, "Pesanan tidak ditemukan.");
    assertPartnerScope(user, existing.partnerId);

    const body = await parseBody(request, orderUpdateSchema);
    return ok(await updateOrder(id, body, user, { ip: getIp(request) }));
  });
}

/**
 * Hapus permanen. Hanya Owner dan hanya untuk pesanan CANCELLED tanpa
 * pembayaran/invoice — aturan lengkap ada di src/lib/order-delete.ts.
 */
export async function DELETE(request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("orders.delete");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const result = await deleteOrder(id);
    return ok(result);
  });
}

```

### /api/orders/[id]/status

Sumber `src/app/api/orders/[id]/status/route.ts`

```typescript
import {
  ApiError,
  assertPartnerScope,
  assertSameOrigin,
  getIp,
  handle,
  ok,
  parseBody,
  requireApiUser,
} from "@/lib/api";
import { changeOrderStatus, getOrder } from "@/lib/orders";
import { orderStatusSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("orders.status");
    assertSameOrigin(request);
    const { id } = await ctx.params;

    const existing = await getOrder(id);
    if (!existing) throw new ApiError(404, "Pesanan tidak ditemukan.");
    assertPartnerScope(user, existing.partnerId);

    const body = await parseBody(request, orderStatusSchema);
    return ok(await changeOrderStatus(id, body, user, { ip: getIp(request) }));
  });
}

```

### /api/orders

Sumber `src/app/api/orders/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createOrder, listOrders } from "@/lib/orders";
import { orderSummary, orderWhere } from "@/lib/order-query";
import { orderCreateSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("orders.view");
    const params = new URL(request.url).searchParams;
    const partnerId = user.role === "PARTNER" ? (user.partnerId ?? "__none__") : null;
    const page = intParam(params.get("page"), 1, 1);
    const pageSize = intParam(params.get("pageSize"), 20, 1, 100);

    const filters = {
      q: params.get("q"),
      status: params.get("status"),
      paymentStatus: params.get("paymentStatus"),
      type: params.get("type"),
      partnerId,
    };

    const [result, summary] = await Promise.all([
      listOrders(orderWhere(filters), { take: pageSize, skip: (page - 1) * pageSize }),
      params.get("summary") === "1" ? orderSummary(partnerId) : Promise.resolve(undefined),
    ]);

    return ok({
      rows: result.rows,
      total: result.count,
      page,
      pageSize,
      pageCount: Math.max(1, Math.ceil(result.count / pageSize)),
      summary,
    });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("orders.create");
    assertSameOrigin(request);
    const body = await parseBody(request, orderCreateSchema);
    const result = await createOrder(body, user, { ip: getIp(request) });
    return ok(result, 201);
  });
}

```

### /api/partner-invoices/[id]/payments

Sumber `src/app/api/partner-invoices/[id]/payments/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { recordPartnerInvoicePayment } from "@/lib/partner-invoices";
import { partnerPaymentSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("partner.invoice");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, partnerPaymentSchema);
    return ok(await recordPartnerInvoicePayment(id, body, user, { ip: getIp(request) }), 201);
  });
}
```

### /api/partner-invoices/[id]/pdf

Sumber `src/app/api/partner-invoices/[id]/pdf/route.ts`

```typescript
import { NextResponse } from "next/server";
import { ApiError, handle, requireApiUser } from "@/lib/api";
import { partnerInvoiceStatusLabel } from "@/lib/constants";
import { getPartnerInvoice, partnerInvoiceBusiness } from "@/lib/partner-invoices";
import { partnerInvoicePdfFileName, renderPartnerInvoicePdf } from "@/lib/partner-invoice-pdf";
import { getSettings } from "@/lib/settings";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Unduh invoice rekap partner sebagai PDF native (bukan hasil print browser).
 * Isi dokumen diambil dari snapshot saat invoice terbit (fallback ke relasi
 * untuk invoice lama) sehingga unduhan ulang selalu sama dengan dokumen asli.
 */
export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("partner.invoice");
    const { id } = await ctx.params;

    const [detail, settings] = await Promise.all([getPartnerInvoice(id), getSettings()]);
    if (!detail) throw new ApiError(404, "Invoice partner tidak ditemukan.");

    const pdf = await renderPartnerInvoicePdf({
      detail,
      business: {
        ...partnerInvoiceBusiness(detail, settings),
        logoUrl: settings.logoUrl,
        showLogo: settings.invoiceLogoEnabled && Boolean(settings.logoUrl),
      },
      statusLabel: partnerInvoiceStatusLabel(detail.invoice.status),
    });

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${partnerInvoicePdfFileName(detail.invoice.invoiceNo)}"`,
        "cache-control": "no-store",
      },
    });
  });
}

```

### /api/partner-invoices/[id]

Sumber `src/app/api/partner-invoices/[id]/route.ts`

```typescript
import { ApiError, handle, ok, requireApiUser } from "@/lib/api";
import { getPartnerInvoice } from "@/lib/partner-invoices";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("partner.invoice");
    const { id } = await ctx.params;
    const detail = await getPartnerInvoice(id);
    if (!detail) throw new ApiError(404, "Invoice partner tidak ditemukan.");
    return ok(detail);
  });
}
```

### /api/partner-invoices/[id]/void

Sumber `src/app/api/partner-invoices/[id]/void/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { voidPartnerInvoice } from "@/lib/partner-invoices";
import { partnerInvoiceVoidSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

/** Batalkan invoice partner (hanya bila belum ada pembayaran). */
export async function POST(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("partner.invoice");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, partnerInvoiceVoidSchema);
    return ok(await voidPartnerInvoice(id, body.reason, user, { ip: getIp(request) }));
  });
}
```

### /api/partner-invoices/billable

Sumber `src/app/api/partner-invoices/billable/route.ts`

```typescript
import { ApiError, handle, ok, requireApiUser } from "@/lib/api";
import { billableOrders } from "@/lib/partner-invoices";

/** Pesanan partner yang bisa ditagihkan pada rentang tanggal tertentu. */
export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("partner.invoice");
    const params = new URL(request.url).searchParams;
    const partnerId = params.get("partnerId");
    const from = params.get("from");
    const to = params.get("to");

    if (!partnerId) throw new ApiError(422, "Partner wajib dipilih.");
    if (!from || !to) throw new ApiError(422, "Rentang tanggal wajib diisi.");

    const start = new Date(`${from}T00:00:00+07:00`);
    const end = new Date(`${to}T23:59:59+07:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new ApiError(422, "Format tanggal tidak valid.");
    }
    if (end.getTime() < start.getTime()) {
      throw new ApiError(422, "Tanggal akhir harus setelah tanggal awal.");
    }

    const orders = await billableOrders(partnerId, start, end);
    return ok({ orders, total: orders.reduce((sum, order) => sum + order.dueAmount, 0) });
  });
}
```

### /api/partner-invoices

Sumber `src/app/api/partner-invoices/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createPartnerInvoice, listPartnerInvoices } from "@/lib/partner-invoices";
import { partnerInvoiceSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("partner.invoice");
    const params = new URL(request.url).searchParams;
    const result = await listPartnerInvoices({
      q: params.get("q"),
      status: params.get("status"),
      partnerId: params.get("partnerId"),
      month: params.get("month"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("partner.invoice");
    assertSameOrigin(request);
    const body = await parseBody(request, partnerInvoiceSchema);
    return ok(await createPartnerInvoice(body, user, { ip: getIp(request) }), 201);
  });
}
```

### /api/partner-ops/dispatch

Sumber `src/app/api/partner-ops/dispatch/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createDispatch, listDispatchBatches } from "@/lib/partner-ops";
import { dispatchSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("partner.ops");
    const params = new URL(request.url).searchParams;
    const result = await listDispatchBatches({
      q: params.get("q"),
      partnerId: params.get("partnerId"),
      month: params.get("month"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("partner.ops");
    assertSameOrigin(request);
    const body = await parseBody(request, dispatchSchema);
    return ok(await createDispatch(body, user, { ip: getIp(request) }), 201);
  });
}
```

### /api/partner-ops/intake/[id]/pdf

Sumber `src/app/api/partner-ops/intake/[id]/pdf/route.ts`

```typescript
import { NextResponse } from "next/server";
import { ApiError, handle, requireApiUser } from "@/lib/api";
import { intakeStatusLabel } from "@/lib/constants";
import { intakePdfFileName, renderIntakePdf, type IntakePdfBusiness } from "@/lib/intake-pdf";
import { getIntakeBatch } from "@/lib/partner-ops";
import { getSettings } from "@/lib/settings";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** Unduh rekap intake partner sebagai PDF native (bukan hasil print browser). */
export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("partner.ops");
    const { id } = await ctx.params;

    const [detail, settings] = await Promise.all([getIntakeBatch(id), getSettings()]);
    if (!detail) throw new ApiError(404, "Batch intake tidak ditemukan.");

    const business: IntakePdfBusiness = {
      name: settings.businessName,
      address: settings.address,
      phone: settings.phone,
      email: settings.email,
      accentColor: settings.invoiceAccent || "#1d68d8",
      footer: settings.invoiceFooter,
      logoUrl: settings.logoUrl,
      showLogo: settings.invoiceLogoEnabled && Boolean(settings.logoUrl),
    };

    const pdf = await renderIntakePdf({
      detail,
      business,
      statusLabel: intakeStatusLabel(detail.batch.status),
    });

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${intakePdfFileName(detail.batch.receiptNo)}"`,
        "cache-control": "no-store",
      },
    });
  });
}
```

### /api/partner-ops/intake/[id]

Sumber `src/app/api/partner-ops/intake/[id]/route.ts`

```typescript
import { ApiError, assertSameOrigin, getIp, handle, ok, requireApiUser } from "@/lib/api";
import { getIntakeBatch, markIntakeProcessing } from "@/lib/partner-ops";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("partner.ops");
    const { id } = await ctx.params;
    const detail = await getIntakeBatch(id);
    if (!detail) throw new ApiError(404, "Batch intake tidak ditemukan.");
    return ok(detail);
  });
}

/** Tandai batch mulai dikerjakan (RECEIVED → PROCESSING). */
export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("partner.ops");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    return ok(await markIntakeProcessing(id, user, { ip: getIp(request) }));
  });
}
```

### /api/partner-ops/intake

Sumber `src/app/api/partner-ops/intake/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createIntake, listIntakeBatches } from "@/lib/partner-ops";
import { intakeSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("partner.ops");
    const params = new URL(request.url).searchParams;
    const result = await listIntakeBatches({
      q: params.get("q"),
      partnerId: params.get("partnerId"),
      status: params.get("status"),
      month: params.get("month"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("partner.ops");
    assertSameOrigin(request);
    const body = await parseBody(request, intakeSchema);
    return ok(await createIntake(body, user, { ip: getIp(request) }), 201);
  });
}
```

### /api/partner-ops/reconcile

Sumber `src/app/api/partner-ops/reconcile/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createAdjustment, listAdjustments, outstandingOverview } from "@/lib/partner-ops";
import { adjustmentSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("partner.ops");
    const params = new URL(request.url).searchParams;
    const partnerId = params.get("partnerId");

    const [outstanding, adjustments] = await Promise.all([
      outstandingOverview({ partnerId }),
      listAdjustments({
        partnerId,
        page: intParam(params.get("page"), 1, 1),
        pageSize: intParam(params.get("pageSize"), 20, 1, 100),
      }),
    ]);

    return ok({ outstanding, adjustments });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("partner.ops");
    assertSameOrigin(request);
    const body = await parseBody(request, adjustmentSchema);
    return ok(await createAdjustment(body, user, { ip: getIp(request) }), 201);
  });
}
```

### /api/partners/[id]

Sumber `src/app/api/partners/[id]/route.ts`

```typescript
import { ApiError, assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { setPartnerStatus, updatePartner } from "@/lib/partners";
import { partnerUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("partners.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, partnerUpdateSchema);

    // Hanya `status` yang dikirim → perlakukan sebagai toggle aktif/nonaktif.
    const keys = Object.keys(body).filter((key) => body[key as keyof typeof body] !== undefined);
    if (keys.length === 1 && typeof body.status === "string") {
      return ok(await setPartnerStatus(id, body.status, user, { ip: getIp(request) }));
    }
    if (keys.length === 0) throw new ApiError(422, "Tidak ada perubahan yang dikirim.");

    return ok(await updatePartner(id, body, user, { ip: getIp(request) }));
  });
}

```

### /api/partners

Sumber `src/app/api/partners/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createPartner, listPartners } from "@/lib/partners";
import { partnerSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("partners.view");
    const params = new URL(request.url).searchParams;
    const result = await listPartners({
      q: params.get("q"),
      status: params.get("status"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("partners.manage");
    assertSameOrigin(request);
    const body = await parseBody(request, partnerSchema);
    return ok(await createPartner(body, user, { ip: getIp(request) }), 201);
  });
}

```

### /api/payments

Sumber `src/app/api/payments/route.ts`

```typescript
import { handle, intParam, ok, requireApiUser } from "@/lib/api";
import { listPayments, paymentSummary } from "@/lib/payments";

export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("payments.create");
    const params = new URL(request.url).searchParams;
    const partnerId = user.role === "PARTNER" ? (user.partnerId ?? "__none__") : null;
    const page = intParam(params.get("page"), 1, 1);
    const pageSize = intParam(params.get("pageSize"), 20, 1, 100);

    const filters = {
      q: params.get("q"),
      method: params.get("method"),
      type: params.get("type"),
      partnerId,
    };

    const [result, summary] = await Promise.all([
      listPayments({ ...filters, page, pageSize }),
      params.get("summary") === "1" ? paymentSummary(partnerId) : Promise.resolve(undefined),
    ]);

    return ok({ ...result, summary });
  });
}

```

### /api/portal/invoices/[id]/pdf

Sumber `src/app/api/portal/invoices/[id]/pdf/route.ts`

```typescript
import { NextResponse } from "next/server";
import { ApiError, handle, requireApiUser } from "@/lib/api";
import { partnerInvoiceStatusLabel } from "@/lib/constants";
import { partnerInvoicePdfFileName, renderPartnerInvoicePdf } from "@/lib/partner-invoice-pdf";
import { partnerInvoiceBusiness } from "@/lib/partner-invoices";
import { portalInvoiceDetail } from "@/lib/portal";
import { getSettings } from "@/lib/settings";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Unduh PDF invoice partner untuk akun portal.
 * Kepemilikan invoice diperiksa lewat `partnerId` sesi, bukan id di URL.
 */
export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser();
    if (!user.partnerId) throw new ApiError(403, "Akun ini tidak terhubung ke partner.");

    const { id } = await ctx.params;
    const [detail, settings] = await Promise.all([portalInvoiceDetail(user.partnerId, id), getSettings()]);
    if (!detail) throw new ApiError(404, "Invoice partner tidak ditemukan.");

    const pdf = await renderPartnerInvoicePdf({
      detail,
      business: {
        ...partnerInvoiceBusiness(detail, settings),
        logoUrl: settings.logoUrl,
        showLogo: settings.invoiceLogoEnabled && Boolean(settings.logoUrl),
      },
      statusLabel: partnerInvoiceStatusLabel(detail.invoice.status),
    });

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${partnerInvoicePdfFileName(detail.invoice.invoiceNo)}"`,
        "cache-control": "no-store",
      },
    });
  });
}

```

### /api/qris/[name]

Sumber `src/app/api/qris/[name]/route.ts`

```typescript
import { readUploadFile } from "@/lib/upload-paths";

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
};

const NAME_PATTERN = /^qris-[A-Za-z0-9-]+\.(png|jpg|webp)$/;

/**
 * Serves the uploaded merchant QRIS image from the persistent upload directory
 * (or the legacy `public/uploads` fallback). The name whitelist prevents
 * traversal and arbitrary reads.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!NAME_PATTERN.test(name)) return new Response(null, { status: 404 });

  const ext = name.slice(name.lastIndexOf(".") + 1);
  const contentType = CONTENT_TYPE_BY_EXT[ext] ?? "application/octet-stream";

  const buffer = await readUploadFile(name);
  if (!buffer) return new Response(null, { status: 404 });

  return new Response(new Uint8Array(buffer), {
    headers: {
      "content-type": contentType,
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}
```

### /api/qris/info

Sumber `src/app/api/qris/info/route.ts`

```typescript
import { fail, getIp, handle, ok, rateLimit } from "@/lib/api";
import {
  buildQrisWhatsappHref,
  buildQrisWhatsappMessage,
  evaluateQrisEligibility,
} from "@/lib/qris";
import { getSettings } from "@/lib/settings";
import { publicOrderPayment } from "@/lib/tracking";
import { resolveQrisAccess } from "@/lib/tracking-lookup";

/**
 * Public, read-only QRIS payment info for ONE order.
 *
 * Financial data requires the signed per-order token from the tracking link.
 * A plain `orderNo` is deliberately NOT accepted here: order numbers are
 * sequential, so accepting one would allow enumeration of payment amounts.
 * Amounts come from the trusted order row — never from query params. Nothing is
 * written: opening the WhatsApp button does NOT mark the order as paid.
 */
export async function GET(request: Request) {
  return handle(async () => {
    rateLimit(`qris:${getIp(request) ?? "unknown"}`, 20, 60_000);

    const params = new URL(request.url).searchParams;
    const queryToken = params.get("t")?.trim() || null;
    const headerToken = request.headers.get("x-tracking-token")?.trim() || null;
    if (queryToken && headerToken && queryToken !== headerToken) {
      return fail(400, "Parameter tautan tidak konsisten.");
    }

    const orderNo = params.get("orderNo");
    const access = resolveQrisAccess({
      token: headerToken ?? queryToken,
      orderNo,
    });
    if (!access.ok) {
      if (access.error === "conflict") return fail(400, "Parameter tautan tidak konsisten.");
      if (access.error === "invalid_token") {
        return fail(403, "Tautan pembayaran tidak valid atau sudah kedaluwarsa.");
      }
      return orderNo?.trim()
        ? fail(403, "Rincian pembayaran hanya tersedia melalui tautan aman dari admin.")
        : fail(400, "Tautan pembayaran wajib disertakan.");
    }

    const [order, settings] = await Promise.all([
      publicOrderPayment(access.orderNo),
      getSettings().catch(() => null),
    ]);
    if (!order) return fail(404, "Pesanan tidak ditemukan. Periksa kembali nomor pesanan Anda.");

    const eligibility = evaluateQrisEligibility({
      enabled: Boolean(settings?.qrisEnabled),
      hasImage: Boolean(settings?.qrisImage),
      total: order.total,
      paid: order.paidAmount,
    });

    const message = settings
      ? buildQrisWhatsappMessage({
          businessName: settings.businessName || "Buna Laundry",
          orderNo: order.orderNo,
          total: order.total,
          outstanding: eligibility.outstanding,
        })
      : "";
    const whatsappHref = settings
      ? buildQrisWhatsappHref(settings.qrisWhatsappNumber, message)
      : null;

    const response = ok({
      orderNo: order.orderNo,
      payable: eligibility.payable,
      reason: eligibility.reason,
      paymentStatus: eligibility.paymentStatus,
      total: order.total,
      paidAmount: order.paidAmount,
      outstanding: eligibility.outstanding,
      qrisImage: settings?.qrisEnabled ? settings.qrisImage || null : null,
      merchantName: settings?.qrisMerchantName || settings?.businessName || "Buna Laundry",
      instructions: settings?.qrisInstructions || "",
      whatsappHref,
    });
    response.headers.set("cache-control", "no-store");
    return response;
  });
}
```

### /api/reports/export

Sumber `src/app/api/reports/export/route.ts`

```typescript
import { NextResponse } from "next/server";
import { ApiError, handle, requireApiUser } from "@/lib/api";
import { writeAudit } from "@/lib/audit";
import { buildReportWorkbook } from "@/lib/export-excel";
import { resolveRange } from "@/lib/reports";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("reports.export");
    const params = new URL(request.url).searchParams;
    const range = resolveRange(params.get("from"), params.get("to"));

    let workbook: Awaited<ReturnType<typeof buildReportWorkbook>>;
    try {
      workbook = await buildReportWorkbook(range.from, range.to);
    } catch (error) {
      console.error("[reports] export failed:", error instanceof Error ? error.message : error);
      throw new ApiError(500, "Gagal membuat file Excel. Silakan coba lagi.");
    }

    await writeAudit({
      user,
      action: "REPORT_EXPORT",
      entity: "Report",
      after: { from: range.from, to: range.to, format: "XLSX" },
    });

    const body = new Uint8Array(workbook.buffer as unknown as ArrayBuffer);
    return new NextResponse(body, {
      status: 200,
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="${workbook.filename}"`,
        "cache-control": "no-store",
      },
    });
  });
}

```

### /api/reports

Sumber `src/app/api/reports/route.ts`

```typescript
import { handle, ok, requireApiUser } from "@/lib/api";
import { buildReport, previousPeriodTotals, resolveRange } from "@/lib/reports";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("reports.view");
    const params = new URL(request.url).searchParams;
    const range = resolveRange(params.get("from"), params.get("to"));
    const [report, previous] = await Promise.all([
      buildReport(range.from, range.to),
      previousPeriodTotals(range),
    ]);
    return ok({ ...report, previous });
  });
}

```

### /api/services/[id]

Sumber `src/app/api/services/[id]/route.ts`

```typescript
import { ApiError, assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { deleteService, getService, setServiceActive, updateService } from "@/lib/services";
import { serviceUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("services.view");
    const { id } = await ctx.params;
    const service = await getService(id);
    if (!service) throw new ApiError(404, "Layanan tidak ditemukan.");
    return ok(service);
  });
}

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("services.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, serviceUpdateSchema);

    // Hanya `active` yang dikirim → perlakukan sebagai toggle status.
    const keys = Object.keys(body).filter((key) => body[key as keyof typeof body] !== undefined);
    if (keys.length === 1 && typeof body.active === "boolean") {
      return ok(await setServiceActive(id, body.active, user, { ip: getIp(request) }));
    }
    if (keys.length === 0) throw new ApiError(422, "Tidak ada perubahan yang dikirim.");

    return ok(await updateService(id, body, user, { ip: getIp(request) }));
  });
}

export async function DELETE(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("services.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    return ok(await deleteService(id, user, { ip: getIp(request) }));
  });
}

```

### /api/services

Sumber `src/app/api/services/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createService, listServices, serviceSummary } from "@/lib/services";
import { serviceSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("services.view");
    const params = new URL(request.url).searchParams;
    const result = await listServices({
      q: params.get("q"),
      category: params.get("category"),
      status: params.get("status"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    const summary = params.get("summary") === "1" ? await serviceSummary() : undefined;
    return ok({ ...result, summary });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("services.manage");
    assertSameOrigin(request);
    const body = await parseBody(request, serviceSchema);
    const service = await createService(body, user, { ip: getIp(request) });
    return ok(service, 201);
  });
}

```

### /api/settings/hero

Sumber `src/app/api/settings/hero/route.ts`

```typescript
import { randomUUID } from "crypto";
import { mkdir, unlink, writeFile } from "fs/promises";
import path from "path";
import { ApiError, assertSameOrigin, getIp, handle, ok, requireApiUser } from "@/lib/api";
import { writeAudit } from "@/lib/audit";
import { getSettings, saveSettings } from "@/lib/settings";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");
const HERO_URL_PREFIX = "/api/hero/";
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
  if (!name || name.includes("..") || name.includes("/") || name.includes("\\")) return;
  await unlink(path.join(UPLOAD_DIR, name)).catch(() => undefined);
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

    await mkdir(UPLOAD_DIR, { recursive: true });
    await writeFile(path.join(UPLOAD_DIR, name), Buffer.from(await file.arrayBuffer()));

    try {
      await saveSettings({ "business.heroImage": `${HERO_URL_PREFIX}${name}` });
    } catch {
      await unlink(path.join(UPLOAD_DIR, name)).catch(() => undefined);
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
```

### /api/settings/logo

Sumber `src/app/api/settings/logo/route.ts`

```typescript
import { randomUUID } from "crypto";
import { mkdir, unlink, writeFile } from "fs/promises";
import path from "path";
import { ApiError, assertSameOrigin, getIp, handle, ok, requireApiUser } from "@/lib/api";
import { writeAudit } from "@/lib/audit";
import { getSettings, saveSettings } from "@/lib/settings";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");
const LOGO_URL_PREFIX = "/api/logo/";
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
  if (!name || name.includes("..") || name.includes("/") || name.includes("\\")) return;
  await unlink(path.join(UPLOAD_DIR, name)).catch(() => undefined);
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

    await mkdir(UPLOAD_DIR, { recursive: true });
    await writeFile(path.join(UPLOAD_DIR, name), Buffer.from(await file.arrayBuffer()));

    try {
      await saveSettings({
        "business.logoUrl": `${LOGO_URL_PREFIX}${name}`,
        "invoice.logoEnabled": "true",
      });
    } catch {
      await unlink(path.join(UPLOAD_DIR, name)).catch(() => undefined);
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
```

### /api/settings/qris

Sumber `src/app/api/settings/qris/route.ts`

```typescript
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
```

### /api/settings

Sumber `src/app/api/settings/route.ts`

```typescript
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

```

### /api/targets/[id]

Sumber `src/app/api/targets/[id]/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { deleteTarget, updateTarget } from "@/lib/targets";
import { targetUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("targets.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, targetUpdateSchema);
    return ok(await updateTarget(id, body.amount, body.note, user, { ip: getIp(request) }));
  });
}

export async function DELETE(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("targets.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    return ok(await deleteTarget(id, user, { ip: getIp(request) }));
  });
}

```

### /api/targets

Sumber `src/app/api/targets/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createTarget, listTargets } from "@/lib/targets";
import { revenueTargetSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("targets.view");
    const params = new URL(request.url).searchParams;
    const result = await listTargets({
      periodType: params.get("periodType"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("targets.manage");
    assertSameOrigin(request);
    const body = await parseBody(request, revenueTargetSchema);
    return ok(await createTarget(body, user, { ip: getIp(request) }), 201);
  });
}

```

### /api/track

Sumber `src/app/api/track/route.ts`

```typescript
import { fail, getIp, handle, ok, rateLimit } from "@/lib/api";
import { publicOrderStatus } from "@/lib/tracking";

/**
 * Public order tracking. Order-number only by design; a per-IP rate limit and a
 * narrow projection limit what a guessing party can harvest. A missing order
 * returns the same 404 as a wrong one so the endpoint does not reveal which
 * numbers exist.
 */
export async function GET(request: Request) {
  return handle(async () => {
    rateLimit(`track:${getIp(request) ?? "unknown"}`, 10, 60_000);

    const raw = new URL(request.url).searchParams.get("orderNo");
    const orderNo = raw?.trim() ?? "";
    if (!orderNo) return fail(400, "Nomor pesanan wajib diisi.");

    const result = await publicOrderStatus(orderNo);
    if (!result) return fail(404, "Pesanan tidak ditemukan. Periksa kembali nomor pesanan Anda.");

    return ok(result);
  });
}
```

### /api/treatments/[id]

Sumber `src/app/api/treatments/[id]/route.ts`

```typescript
import { ApiError, assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { deleteTreatment, setTreatmentActive, updateTreatment } from "@/lib/services";
import { prisma } from "@/lib/db";
import { treatmentUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("services.view");
    const { id } = await ctx.params;
    const treatment = await prisma.treatment.findUnique({
      where: { id },
      include: { _count: { select: { orderItemTreatments: true } } },
    });
    if (!treatment) throw new ApiError(404, "Treatment tidak ditemukan.");
    return ok(treatment);
  });
}

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("services.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, treatmentUpdateSchema);

    const keys = Object.keys(body).filter((key) => body[key as keyof typeof body] !== undefined);
    if (keys.length === 1 && typeof body.active === "boolean") {
      return ok(await setTreatmentActive(id, body.active, user, { ip: getIp(request) }));
    }
    if (keys.length === 0) throw new ApiError(422, "Tidak ada perubahan yang dikirim.");

    return ok(await updateTreatment(id, body, user, { ip: getIp(request) }));
  });
}

export async function DELETE(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("services.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    return ok(await deleteTreatment(id, user, { ip: getIp(request) }));
  });
}

```

### /api/treatments

Sumber `src/app/api/treatments/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createTreatment, listTreatments, treatmentOptions } from "@/lib/services";
import { treatmentSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("services.view");
    const params = new URL(request.url).searchParams;

    if (params.get("mode") === "options") {
      return ok(await treatmentOptions());
    }

    const result = await listTreatments({
      q: params.get("q"),
      status: params.get("status"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("services.manage");
    assertSameOrigin(request);
    const body = await parseBody(request, treatmentSchema);
    const treatment = await createTreatment(body, user, { ip: getIp(request) });
    return ok(treatment, 201);
  });
}

```

### /api/users/[id]

Sumber `src/app/api/users/[id]/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { updateUser } from "@/lib/users";
import { userUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const actor = await requireApiUser("users.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, userUpdateSchema);
    return ok(await updateUser(id, body, actor, { ip: getIp(request) }));
  });
}

```

### /api/users

Sumber `src/app/api/users/route.ts`

```typescript
import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createUser, listUsers } from "@/lib/users";
import { userCreateSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("users.manage");
    const params = new URL(request.url).searchParams;
    const result = await listUsers({
      q: params.get("q"),
      role: params.get("role"),
      status: params.get("status"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("users.manage");
    assertSameOrigin(request);
    const body = await parseBody(request, userCreateSchema);
    const created = await createUser(body, user, { ip: getIp(request) });
    return ok(created, 201);
  });
}

```

## Pembaruan 2.2

GET /api/dashboard menggunakan dashboardStats dan laporan bulan berjalan dari server; report hanya tersedia untuk reports.view. GET /api/mobile/catalog (orders.create) mengembalikan partner aman, default tax/pickup/delivery serta harga per serviceId; token provider tidak ikut dikirim. GET /api/partner-ops/summary memakai perhitungan operasional web. Tidak ada migration.

Master data mobile memakai endpoint CRUD web yang sudah ada. Harga khusus mitra dibaca melalui katalog; endpoint pengelolaan harga khusus tidak tersedia. Operasi intake/dispatch/adjustment dan PDF asli memakai endpoint partner-ops. Berat item dipertahankan saat pricing pesanan melalui weightKg.

Invoice mitra menerima sendNotification (defaulttrue demi kompatibilitas web), pembayaran mitra menerima sendNotification (defaultfalse). Event PARTNER_PAYMENT_RECEIVED memakai referensi kuitansi alokasi dan deduplikasi per invoice/reference. Gateway diantrekan dalam transaksi; kegagalan notifikasi setelah commit tidak mengubah pembayaran menjadi gagal.

Print memakai PDF terautentikasi yang diunduh ke cache privat lalu dialog cetak Android. API tidak menerima URL arbitrary; unduhan menolak redirect, mengecek MIME/header, serta menghapus sesi pada401. Dialog/printer native tetap perlu diuji di HP.
