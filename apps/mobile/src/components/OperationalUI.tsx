import React from "react";
import { View, Text, Pressable, StyleSheet, TextInput } from "react-native";
import Svg, { Path, Circle, Rect } from "react-native-svg";
import { colors as c, money } from "../theme";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "../domain";
const paths: Record<string, string> = {
  home: "M3 10 12 3l9 7M5 9v12h5v-7h4v7h5V9",
  plus: "M12 5v14M5 12h14",
  orders: "M8 4H5v17h14V4h-3M8 3h8v4H8zM8 12h8M8 16h5",
  menu: "M4 6h16M4 12h16M4 18h16",
  search: "m16 16 5 5",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  chevron: "m9 5 7 7-7 7",
  refresh:
    "M20 7v5h-5M4 17v-5h5M5 8a7 7 0 0 1 12-3l3 3M4 16l3 3a7 7 0 0 0 12-3",
  users: "M4 21v-3a5 5 0 0 1 10 0v3M17 13a5 5 0 0 1 4 5v3",
  clock: "M12 7v5l3 2",
  check: "m5 12 4 4L19 6",
  bag: "M5 7h14l2 14H3L5 7zM9 8V6a3 3 0 0 1 6 0v2",
  logout: "M9 4H4v16h5M9 12h12m-5-5 5 5-5 5",
  tag: "M3 3h8l10 10-8 8L3 11V3z",
  wallet: "M3 6h17v15H3V6zm0 0 14-3v3m-2 5h7v5h-7z",
  shield: "m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3z",
  spark: "m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2z",
};
export function Icon({
  name,
  size = 22,
  color = c.text,
}: {
  name: string;
  size?: number;
  color?: string;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === "washer" ? (
        <>
          <Rect x="3" y="2" width="18" height="20" rx="4" />
          <Circle cx="12" cy="14" r="5" />
          <Path d="M7 6h1m4 0h5M7 14q3-3 5 0t5 0" />
        </>
      ) : (
        <>
          <Path d={paths[name] || paths.orders} />
          {["clock", "search"].includes(name) && (
            <Circle
              cx={name === "search" ? 10.5 : 12}
              cy={name === "search" ? 10.5 : 12}
              r={name === "search" ? 6.5 : 9}
            />
          )}
          {name === "users" && (
            <>
              <Circle cx="9" cy="7" r="4" />
              <Path d="M17 3a4 4 0 0 1 0 8" />
            </>
          )}
        </>
      )}
    </Svg>
  );
}
export function QuantityInput({
  value,
  onChangeText,
  unit,
}: {
  value: string;
  onChangeText: (v: string) => void;
  unit: string;
}) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ fontSize: 17, fontWeight: "600", color: c.text }}>
        Jumlah / berat cucian
      </Text>
      <View
        style={{
          backgroundColor: "white",
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: 20,
          padding: 18,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <TextInput
            accessibilityLabel={`Jumlah atau berat dalam ${unit}`}
            keyboardType="decimal-pad"
            value={value}
            onChangeText={onChangeText}
            placeholder="0"
            placeholderTextColor="#A2AFBC"
            style={{
              flex: 1,
              minHeight: 60,
              fontSize: 36,
              fontWeight: "600",
              color: c.text,
              padding: 0,
            }}
          />
          <Text style={{ fontSize: 18, color: c.muted }}>
            {unit.toLowerCase()}
          </Text>
        </View>
        <Text style={{ fontSize: 14, lineHeight: 22, color: c.muted }}>
          Masukkan jumlah sesuai layanan yang dipilih.
        </Text>
      </View>
    </View>
  );
}
export function Brand() {
  return (
    <View style={u.brand}>
      <View style={u.mark}>
        <Icon name="washer" color="white" size={27} />
      </View>
      <View>
        <Text style={u.wordmark}>
          BUNA<Text style={{ fontWeight: "400" }}> laundry</Text>
        </Text>
        <Text style={u.subtle}>Rapi setiap hari.</Text>
      </View>
    </View>
  );
}
export function Section({
  title,
  action,
  onPress,
}: {
  title: string;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View style={u.section}>
      <Text style={u.sectionTitle}>{title}</Text>
      {action && (
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          style={u.textAction}
        >
          <Text style={u.link}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}
export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      onPress={onPress}
      style={[u.chip, selected && u.chipSelected]}
    >
      <Text style={[u.chipText, selected && { color: "white" }]}>{label}</Text>
    </Pressable>
  );
}
export function ChoiceRow({
  title,
  subtitle,
  selected,
  onPress,
  icon = "bag",
}: {
  title: string;
  subtitle?: string;
  selected: boolean;
  onPress: () => void;
  icon?: string;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      onPress={onPress}
      style={[u.choice, selected && u.choiceSelected]}
    >
      <View style={[u.choiceIcon, selected && { backgroundColor: "#DDEDFC" }]}>
        <Icon name={icon} color={selected ? c.primary : c.muted} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={u.choiceTitle}>{title}</Text>
        {subtitle && <Text style={u.subtle}>{subtitle}</Text>}
      </View>
      <View
        style={[
          u.radio,
          selected && { borderColor: c.primary, backgroundColor: c.primary },
        ]}
      >
        {selected && <Icon name="check" color="white" size={15} />}
      </View>
    </Pressable>
  );
}
export function Steps({ step }: { step: number }) {
  return (
    <View style={u.steps}>
      {["Pelanggan", "Layanan", "Pembayaran"].map((label, i) => (
        <View key={label} style={u.step}>
          <View
            style={[u.stepLine, i < step && { backgroundColor: c.primary }]}
          />
          <View
            style={[u.stepCircle, i < step && { backgroundColor: c.primary }]}
          >
            {i + 1 < step ? (
              <Icon name="check" color="white" size={16} />
            ) : (
              <Text
                style={{
                  fontWeight: "700",
                  color: i < step ? "white" : c.muted,
                }}
              >
                {i + 1}
              </Text>
            )}
          </View>
          <Text
            style={{
              fontSize: 14,
              fontWeight: i + 1 === step ? "700" : "400",
              color: i + 1 === step ? c.text : c.muted,
            }}
          >
            {label}
          </Text>
        </View>
      ))}
    </View>
  );
}
export function OrderCard({
  order,
  onPress,
}: {
  order: any;
  onPress: () => void;
}) {
  const ready = ["READY", "COMPLETED"].includes(order.status);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Buka pesanan ${order.orderNo}`}
      onPress={onPress}
      style={u.order}
    >
      <View style={u.between}>
        <Text style={u.orderNumber}>{order.orderNo}</Text>
        <View
          style={[u.badge, { backgroundColor: ready ? "#E8F6EF" : c.light }]}
        >
          <View
            style={[u.dot, { backgroundColor: ready ? "#21815A" : c.primary }]}
          />
          <Text
            style={{
              fontSize: 13,
              fontWeight: "600",
              color: ready ? "#21684C" : c.primary,
            }}
          >
            {(ORDER_STATUS_LABELS as any)[order.status] || order.status}
          </Text>
        </View>
      </View>
      <Text style={u.customer}>
        {order.customer?.name || order.partner?.name || "Pelanggan"}
      </Text>
      <Text style={u.subtle} numberOfLines={2}>
        {order.items?.map((x: any) => x.serviceName).join(" · ") ||
          "Lihat rincian layanan"}
      </Text>
      <View style={u.orderFooter}>
        <View>
          <Text style={u.amount}>{money(order.total)}</Text>
          <Text
            style={[
              u.subtle,
              { color: order.paymentStatus === "PAID" ? "#21815A" : c.muted },
            ]}
          >
            {(PAYMENT_STATUS_LABELS as any)[order.paymentStatus] ||
              order.paymentStatus}
          </Text>
        </View>
        <View style={u.openOrder}>
          <Icon name="arrow" color={c.primary} size={20} />
        </View>
      </View>
    </Pressable>
  );
}
export function Home({
  name,
  summary,
  orders,
  onNew,
  onOrders,
  onOpen,
  onRefresh,
  canCreate,
}: {
  name: string;
  summary: any;
  orders: any[];
  onNew: () => void;
  onOrders: (filter?: string) => void;
  onOpen: (id: string) => void;
  onRefresh: () => void;
  canCreate: boolean;
}) {
  return (
    <>
      <View style={u.greeting}>
        <Text style={u.subtle}>
          {new Date().toLocaleDateString("id-ID", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </Text>
        <Text style={u.heading}>
          Selamat bekerja,{"\n"}
          <Text style={{ fontWeight: "400" }}>{name.split(" ")[0]}.</Text>
        </Text>
        <Text style={u.support}>Biar hari ini berjalan lebih ringan.</Text>
      </View>
      {canCreate && (
        <Pressable accessibilityRole="button" onPress={onNew} style={u.hero}>
          <View style={u.heroOrb} />
          <View style={u.heroTop}>
            <View style={u.heroIcon}>
              <Icon name="plus" size={26} color="white" />
            </View>
            <Text style={u.heroEyebrow}>MULAI DARI SINI</Text>
          </View>
          <Text style={u.heroTitle}>Terima cucian{"\n"}baru.</Text>
          <View style={u.between}>
            <Text style={u.heroCaption}>Buat transaksi</Text>
            <View style={u.heroArrow}>
              <Icon name="arrow" color={c.primary} />
            </View>
          </View>
        </Pressable>
      )}
      <Section
        title="Ringkasan pekerjaan"
        action="Segarkan"
        onPress={onRefresh}
      />
      <View style={u.stats}>
        {[
          ["Pesanan masuk", summary?.today, "orders", ""],
          ["Sedang diproses", summary?.active, "washer", "active"],
          ["Siap diambil", summary?.ready, "check", "READY"],
        ].map(([label, value, icon, filter]) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            onPress={() => onOrders(filter)}
            style={u.stat}
          >
            <Icon name={icon} size={21} color={c.primary} />
            <Text style={u.statValue}>{value ?? "—"}</Text>
            <Text style={u.statLabel}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Section
        title="Pesanan terbaru"
        action="Lihat semua"
        onPress={() => onOrders()}
      />
      {orders.length ? (
        orders
          .slice(0, 3)
          .map((o) => (
            <OrderCard key={o.id} order={o} onPress={() => onOpen(o.id)} />
          ))
      ) : (
        <View style={u.empty}>
          <Icon name="bag" size={32} color={c.primary} />
          <Text style={u.choiceTitle}>Belum ada pesanan ditampilkan</Text>
          <Text style={u.subtle}>Pesanan dari server akan tampil di sini.</Text>
        </View>
      )}
    </>
  );
}
export function MenuRow({
  title,
  icon = "orders",
  onPress,
}: {
  title: string;
  icon?: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={u.menuRow}>
      <View style={u.choiceIcon}>
        <Icon name={icon} color={c.primary} />
      </View>
      <Text style={[u.choiceTitle, { flex: 1 }]}>{title}</Text>
      <Icon name="chevron" size={18} color={c.muted} />
    </Pressable>
  );
}
export function BottomBar({
  tab,
  onChange,
}: {
  tab: string;
  onChange: (t: string) => void;
}) {
  return (
    <View style={u.bottom}>
      {[
        ["Beranda", "home"],
        ["Kasir", "plus"],
        ["Pesanan", "orders"],
        ["Menu", "menu"],
      ].map(([title, icon]) => (
        <Pressable
          key={title}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === title }}
          aria-selected={tab === title}
          onPress={() => onChange(title)}
          style={u.navItem}
        >
          <View
            style={[u.navIcon, tab === title && { backgroundColor: c.light }]}
          >
            <Icon
              name={icon}
              size={23}
              color={tab === title ? c.primary : c.muted}
            />
          </View>
          <Text
            style={{
              fontSize: 14,
              fontWeight: tab === title ? "700" : "500",
              color: tab === title ? c.primary : c.muted,
            }}
          >
            {title}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
const u = StyleSheet.create({
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  mark: {
    width: 45,
    height: 45,
    borderRadius: 15,
    backgroundColor: c.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  wordmark: {
    fontSize: 20,
    fontWeight: "800",
    color: c.text,
    letterSpacing: -0.6,
  },
  subtle: { fontSize: 14, lineHeight: 21, color: c.muted },
  greeting: { gap: 8, paddingTop: 10, paddingBottom: 8 },
  heading: {
    fontSize: 32,
    lineHeight: 39,
    fontWeight: "700",
    letterSpacing: -1,
    color: c.text,
  },
  support: { fontSize: 16, lineHeight: 24, color: c.muted },
  hero: {
    backgroundColor: "#175BD1",
    padding: 24,
    borderRadius: 26,
    overflow: "hidden",
    gap: 16,
  },
  heroOrb: {
    position: "absolute",
    width: 260,
    height: 260,
    borderRadius: 130,
    borderWidth: 42,
    borderColor: "#ffffff0c",
    right: -100,
    top: -35,
  },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  heroIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "#ffffff20",
    alignItems: "center",
    justifyContent: "center",
  },
  heroEyebrow: {
    color: "#D6E5FF",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 2,
  },
  heroTitle: {
    fontSize: 32,
    lineHeight: 37,
    fontWeight: "600",
    letterSpacing: -0.6,
    color: "white",
  },
  heroCaption: { color: "white", fontSize: 17, fontWeight: "600" },
  heroArrow: {
    width: 39,
    height: 39,
    borderRadius: 20,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
  },
  between: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  section: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    gap: 8,
    flexWrap: "wrap",
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.4,
    color: c.text,
  },
  textAction: { minHeight: 48, justifyContent: "center" },
  link: { fontSize: 15, fontWeight: "600", color: c.primary },
  stats: { flexDirection: "row", gap: 9 },
  stat: {
    flex: 1,
    backgroundColor: "white",
    padding: 14,
    borderRadius: 18,
    gap: 8,
    borderWidth: 1,
    borderColor: c.border,
  },
  statValue: {
    fontSize: 28,
    fontWeight: "600",
    letterSpacing: -1,
    color: c.text,
  },
  statLabel: { fontSize: 13, lineHeight: 19, color: c.muted },
  order: {
    backgroundColor: "white",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.border,
    padding: 18,
    gap: 10,
  },
  orderNumber: {
    fontSize: 13,
    fontWeight: "600",
    color: c.muted,
    letterSpacing: 0.4,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    gap: 5,
  },
  dot: { width: 5, height: 5, borderRadius: 3 },
  customer: {
    fontSize: 20,
    fontWeight: "600",
    color: c.text,
    letterSpacing: -0.4,
  },
  orderFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderColor: c.border,
    paddingTop: 12,
    marginTop: 2,
  },
  amount: { fontSize: 19, fontWeight: "700", color: c.text, marginBottom: 3 },
  openOrder: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.light,
  },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: "white",
    gap: 12,
    minHeight: 76,
    marginBottom: 8,
  },
  choiceSelected: { borderColor: c.primary, backgroundColor: "#F0F6FF" },
  choiceIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: c.light,
    alignItems: "center",
    justifyContent: "center",
  },
  choiceTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: c.text,
    lineHeight: 24,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#C9D3DD",
    alignItems: "center",
    justifyContent: "center",
  },
  chip: {
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 19,
    justifyContent: "center",
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: c.border,
    marginRight: 8,
  },
  chipSelected: { backgroundColor: c.text, borderColor: c.text },
  chipText: { fontSize: 15, fontWeight: "600", color: c.muted },
  steps: { flexDirection: "row", paddingVertical: 12 },
  step: { flex: 1, alignItems: "center", gap: 10 },
  stepLine: {
    position: "absolute",
    height: 2,
    backgroundColor: c.border,
    left: 0,
    right: 0,
    top: 16,
  },
  stepCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#E8EDF2",
    alignItems: "center",
    justifyContent: "center",
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "white",
    padding: 14,
    minHeight: 76,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: c.border,
  },
  bottom: {
    flexDirection: "row",
    backgroundColor: "white",
    borderTopWidth: 1,
    borderColor: c.border,
    paddingTop: 8,
    paddingBottom: 4,
  },
  navItem: { flex: 1, minHeight: 65, alignItems: "center", gap: 3 },
  navIcon: {
    width: 54,
    height: 34,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: {
    alignItems: "center",
    gap: 10,
    paddingVertical: 32,
    paddingHorizontal: 24,
    backgroundColor: "white",
    borderRadius: 20,
  },
});
