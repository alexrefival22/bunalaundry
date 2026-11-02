export const colors = {
  primary: "#1565C0",
  secondary: "#2979FF",
  light: "#EAF3FF",
  background: "#F7FAFF",
  surface: "#FFFFFF",
  text: "#172B4D",
  muted: "#64748B",
  success: "#16A34A",
  error: "#DC2626",
};
export const money = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
