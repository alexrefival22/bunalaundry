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
  const [settings, whatsapp] = await Promise.all([getSettings(), Promise.resolve(whatsappConfig())]);

  return (
    <>
      <PageHeader
        title="Pengaturan"
        description="Identitas bisnis, kebijakan diskon & pajak, tampilan invoice, dan template pesan WhatsApp."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "Pengaturan" }]}
        actions={
          <span className="flex items-center gap-1.5 text-xs text-muted">
            <Settings2 className="h-3.5 w-3.5" />
            Berlaku untuk seluruh aplikasi
          </span>
        }
      />

      <SettingsForm
        initial={settings}
        defaultTemplates={DEFAULT_TEMPLATES}
        canManage={can(user.role, "settings.manage")}
        whatsapp={whatsapp}
      />
    </>
  );
}
