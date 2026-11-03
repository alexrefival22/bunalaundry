export const colors = {
  border: "#E6ECF1",
  primary: "#2459FF",
  secondary: "#2979FF",
  light: "#EAF3FF",
  background: "#FFFFFF",
  surface: "#FFFFFF",
  text: "#111D34",
  muted: "#607184",
  success: "#16A34A",
  error: "#DC2626",
};
export const money = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
