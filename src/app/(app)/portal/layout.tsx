import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { homePathForRole, requireUser } from "@/lib/auth";

/** Portal hanya untuk akun partner; staf diarahkan ke dashboard. */
export default async function PortalLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  if (user.role !== "PARTNER") redirect(homePathForRole(user.role));
  return <>{children}</>;
}
