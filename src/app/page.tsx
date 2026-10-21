import { redirect } from "next/navigation";
import { getCurrentUser, homePathForRole } from "@/lib/auth";

/** Entry point: send signed-in users to their role home, guests to /login. */
export default async function RootPage() {
  const user = await getCurrentUser();
  redirect(user ? homePathForRole(user.role) : "/login");
}