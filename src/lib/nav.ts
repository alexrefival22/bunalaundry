import {
  BarChart3,
  Banknote,
  Building2,
  FileSpreadsheet,
  FileText,
  Globe2,
  Handshake,
  LayoutDashboard,
  MessageCircle,
  PackageOpen,
  Percent,
  Receipt,
  ScrollText,
  Settings,
  Shirt,
  Target,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { can, type Permission, type Role } from "./constants";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  permission: Permission;
  /** Only shown to partner accounts (they get their own portal). */
  partnerOnly?: boolean;
  description?: string;
};

export type NavGroup = { label: string; items: NavItem[] };

export const STAFF_NAV: NavGroup[] = [
  {
    label: "Operasional",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, permission: "dashboard.view" },
      { label: "Pesanan", href: "/orders", icon: Receipt, permission: "orders.view", description: "Antrian, status, detail" },
      { label: "Pelanggan", href: "/customers", icon: Users, permission: "customers.view" },
      { label: "Layanan & Harga", href: "/services", icon: Shirt, permission: "services.view" },
      { label: "Pembayaran", href: "/payments", icon: Banknote, permission: "payments.create" },
      { label: "Invoice", href: "/invoices", icon: FileText, permission: "invoices.view" },
    ],
  },
  {
    label: "Partner & Korporat",
    items: [
      { label: "Data Partner", href: "/partners", icon: Handshake, permission: "partners.view" },
      {
        label: "Operasional Partner",
        href: "/partner-ops",
        icon: PackageOpen,
        permission: "partner.ops",
        description: "Intake, pengiriman, rekonsiliasi item",
      },
      { label: "Invoice Partner", href: "/partner-invoices", icon: FileSpreadsheet, permission: "partner.invoice" },
    ],
  },
  {
    label: "Keuangan & Analitik",
    items: [
      { label: "Pengeluaran", href: "/expenses", icon: Percent, permission: "expenses.manage" },
      { label: "Laporan", href: "/reports", icon: BarChart3, permission: "reports.view" },
      { label: "Target & KPI", href: "/targets", icon: Target, permission: "targets.view" },
    ],
  },
  {
    label: "Sistem",
    items: [
      { label: "Notifikasi WhatsApp", href: "/whatsapp", icon: MessageCircle, permission: "whatsapp.view" },
      { label: "Pengguna", href: "/users", icon: UserCog, permission: "users.manage" },
      { label: "Pengaturan", href: "/settings", icon: Settings, permission: "settings.view" },
      { label: "Audit Log", href: "/audit", icon: ScrollText, permission: "audit.view" },
    ],
  },
];

export const PARTNER_NAV: NavGroup[] = [
  {
    label: "Portal Partner",
    items: [
      { label: "Ringkasan", href: "/portal", icon: LayoutDashboard, permission: "portal.view", partnerOnly: true },
      { label: "Pesanan Saya", href: "/portal/orders", icon: Receipt, permission: "orders.view", partnerOnly: true },
      { label: "Invoice Saya", href: "/portal/invoices", icon: FileSpreadsheet, permission: "invoices.view", partnerOnly: true },
      { label: "Laporan", href: "/portal/reports", icon: BarChart3, permission: "reports.view", partnerOnly: true },
      { label: "Profil Partner", href: "/portal/profile", icon: Building2, permission: "portal.view", partnerOnly: true },
    ],
  },
];

/** Filters the navigation down to what the signed-in role may actually open. */
export function navForRole(role: Role | string): NavGroup[] {
  if (role === "PARTNER") {
    return PARTNER_NAV.map((group) => ({
      ...group,
      items: group.items.filter((item) => can(role, item.permission)),
    })).filter((group) => group.items.length > 0);
  }

  return STAFF_NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.partnerOnly && can(role, item.permission)),
  })).filter((group) => group.items.length > 0);
}

/** Longest-prefix match so nested routes keep their parent highlighted. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/dashboard" || href === "/portal") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export const PUBLIC_NAV_ICON = Globe2;