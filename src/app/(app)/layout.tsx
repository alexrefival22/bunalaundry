import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { ToastProvider } from "@/components/ui/toast";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

/**
 * Authenticated area (staff console + partner portal).
 * The shell is a client component, so the toast provider wraps it here.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const settings = await getSettings();

  return (
    <ToastProvider>
      <AppShell user={user} businessName={settings.businessName}>
        {children}
      </AppShell>
    </ToastProvider>
  );
}