import type { ReactNode } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import { ToastProvider } from "@/components/ui/toast";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

/** The authenticated area is never a search target, whichever child route renders. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Authenticated area (staff console + partner portal).
 * The shell is a client component, so the toast provider wraps it here.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const settings = await getSettings();

  return (
    <ToastProvider>
      <AppShell user={user} businessName={settings.businessName} logoUrl={settings.logoUrl}>
        {children}
      </AppShell>
    </ToastProvider>
  );
}