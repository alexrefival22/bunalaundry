import { Settings2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/constants";
import { DEFAULT_TEMPLATES, getSettings } from "@/lib/settings";
import { whatsappConfig } from "@/lib/whatsapp";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "Pengaturan" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requirePermission("settings.view");
  const settings = await getSettings();
  const whatsapp = whatsappConfig(settings);
  const canManage = can(user.role, "settings.manage");

  // Token Fonnte/Wablas dan nomor konfirmasi QRIS bersifat rahasia: hanya
  // ditampilkan kepada OWNER; peran lain menerima nilai ter-redaksi.
  const initialForForm = canManage
    ? settings
    : {
        ...settings,
        whatsappFonnteToken: "",
        whatsappWablasToken: "",
        qrisWhatsappNumber: "",
      };

  return (
    <>
      <PageHeader
        title="Pengaturan"
        description="Identitas bisnis, pembayaran QRIS, kebijakan diskon & pajak, tampilan invoice, dan template pesan WhatsApp."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "Pengaturan" }]}
        actions={
          <span className="flex items-center gap-1.5 text-xs text-muted">
            <Settings2 className="h-3.5 w-3.5" />
            Berlaku untuk seluruh aplikasi
          </span>
        }
      />

      <SettingsForm
        initial={initialForForm}
        defaultTemplates={DEFAULT_TEMPLATES}
        canManage={canManage}
        whatsapp={whatsapp}
      />
    </>
  );
}
