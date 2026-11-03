export const colors = {
  border: "#E6ECF1",
  primary: "#175BD1",
  secondary: "#2979FF",
  light: "#EAF3FF",
  background: "#F4F6F8",
  surface: "#FFFFFF",
  text: "#182D43",
  muted: "#687A8B",
  success: "#16A34A",
  error: "#DC2626",
};
export const money = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
