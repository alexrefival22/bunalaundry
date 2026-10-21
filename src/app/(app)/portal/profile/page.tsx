import { Building2, Mail, MapPin, Phone, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { BILLING_CYCLES } from "@/lib/constants";
import { formatIDR } from "@/lib/format";
import { partnerPortalStats } from "@/lib/stats";

export const metadata = { title: "Profil Partner" };
export const dynamic = "force-dynamic";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b py-2 text-sm last:border-b-0">
      <span className="text-muted">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}

export default async function PortalProfilePage() {
  const user = await requireUser();
  if (!user.partnerId) {
    return (
      <EmptyState
        icon={<Building2 className="h-5 w-5" />}
        title="Akun belum terhubung ke partner"
        description="Hubungi admin Buna Laundry agar akun Anda dihubungkan dengan data partner."
      />
    );
  }

  const stats = await partnerPortalStats(user.partnerId);
  const profile = stats.profile;

  if (!profile) {
    return (
      <EmptyState
        icon={<Building2 className="h-5 w-5" />}
        title="Data partner tidak ditemukan"
        description="Hubungi admin Buna Laundry untuk memperbaiki data partner Anda."
      />
    );
  }

  return (
    <>
      <PageHeader
        title="Profil Partner"
        description="Data identitas dan ketentuan kerja sama yang tercatat pada sistem Buna Laundry."
        breadcrumb={[{ label: "Portal", href: "/portal" }, { label: "Profil Partner" }]}
        actions={
          <Badge tone={profile.status === "ACTIVE" ? "success" : "neutral"}>
            {profile.status === "ACTIVE" ? "Partner aktif" : "Partner nonaktif"}
          </Badge>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Identitas partner" description={`Kode ${profile.code}`} />
          <CardBody className="space-y-1">
            <Row label="Nama" value={profile.name} />
            <Row label="Kategori" value={profile.category ?? "—"} />
            <Row label="Siklus tagihan" value={BILLING_CYCLES.find((c) => c.value === profile.billingCycle)?.label ?? profile.billingCycle} />
            <Row label="Termin pembayaran" value={`${profile.paymentTermDays} hari`} />
            <Row label="Limit kredit" value={stats.creditLimit > 0 ? formatIDR(stats.creditLimit) : "Tanpa limit"} />
            <Row label="Sisa tagihan" value={formatIDR(stats.outstandingAmount)} />
            <Row label="Invoice belum lunas" value={`${stats.invoices.unpaid} invoice`} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Kontak & alamat" description="Hubungi admin bila ada perubahan data." />
          <CardBody className="space-y-3">
            <div className="flex items-start gap-2 text-sm">
              <UserRound className="mt-0.5 h-4 w-4 text-muted" />
              <div>
                <p className="font-medium">{profile.picName ?? "Belum ada PIC"}</p>
                <p className="text-xs text-muted">Penanggung jawab</p>
              </div>
            </div>
            <div className="flex items-start gap-2 text-sm">
              <Phone className="mt-0.5 h-4 w-4 text-muted" />
              <p>{profile.phone ?? "—"}</p>
            </div>
            <div className="flex items-start gap-2 text-sm">
              <Mail className="mt-0.5 h-4 w-4 text-muted" />
              <p>{profile.email ?? "—"}</p>
            </div>
            <div className="flex items-start gap-2 text-sm">
              <MapPin className="mt-0.5 h-4 w-4 text-muted" />
              <p className="whitespace-pre-wrap">{profile.address ?? "—"}</p>
            </div>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Akun login" description="Akun yang dipakai untuk mengakses portal ini." />
          <CardBody className="space-y-1">
            <Row label="Nama" value={user.name} />
            <Row label="Email" value={user.email} />
            <Row label="Peran" value="Partner / Client" />
          </CardBody>
          <CardBody className="pt-0">
            <p className="text-xs text-muted">
              Perubahan nama, kontak, termin, atau limit kredit hanya dapat dilakukan oleh admin Buna Laundry.
            </p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
