import { Touch, SoftScene } from "./src/components/Touch";
import { menuArtIndex } from "./src/components/Artwork";
import { OpeningSplash } from "./src/components/OpeningSplash";
import { CustomerPicker, type CustomerMode } from "./src/components/CustomerPicker";
import { CustomerForm } from "./src/components/CustomerForm";
import { Dropdown, NotificationToggle } from "./src/components/FormControls";
import { exportInvoicePdf } from "./src/invoice-export";
import { checkoutDiscount, notificationFeedback } from "./src/checkout";
import {
  Brand,
  QuantityInput,
  Icon,
  Home,
  BottomBar,
  ChoiceRow,
  Chip,
  Steps,
  OrderCard,
  MenuRow,
} from "./src/components/OperationalUI";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState, useEffect, useRef } from "react";
import {
  Text,
  View,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  BackHandler,
  Share,
  AppState,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { request, writeOnce, logout, onExpired } from "./src/api";
import { colors as c, money } from "./src/theme";
import {
  can,
  canTransition,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_METHODS,
  ORDER_STATUSES,
} from "./src/domain";
import { computeOrderTotals } from "./src/pricing";
const Button = ({
  title,
  onPress,
  disabled = false,
  primary = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
}) => (
  <Touch
    accessibilityRole="button"
    disabled={disabled}
    onPress={onPress}
    style={[s.button, primary && s.primaryButton, disabled && { opacity: 0.4 }]}
  >
    <Text style={[s.buttonText, primary && { color: "white" }]}>{title}</Text>
  </Touch>
);
const Field = ({
  label,
  value,
  onChangeText,
  secureTextEntry = false,
  numeric = false,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  secureTextEntry?: boolean;
  numeric?: boolean;
}) => (
  <View>
    <Text style={s.label}>{label}</Text>
    <TextInput
      accessibilityLabel={label}
      style={s.input}
      value={value}
      onChangeText={onChangeText}
      secureTextEntry={secureTextEntry}
      autoCapitalize="none"
      keyboardType={numeric ? "decimal-pad" : "default"}
    />
  </View>
);
const Card = ({ children }: { children: React.ReactNode }) => (
  <View style={s.card}>{children}</View>
);
type User = { name: string; role: string; permissions: string[] };
type Service = {
  id: string;
  name: string;
  unit: string;
  price: number;
  active: boolean;
};
type Line = {
  serviceId: string;
  serviceName: string;
  serviceUnit: string;
  unitPrice: number;
  quantity: number;
  treatments: never[];
};
function Main() {
  const [user, setUser] = useState<User | null>(null),
    [boot, setBoot] = useState(true),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState("");
  const params = useLocalSearchParams<{ tab?: string }>();
  const tab = ["Beranda", "Kasir", "Pesanan", "Menu"].includes(params.tab || "")
    ? params.tab!
    : "Beranda";
  const setTab = (tab: string) => router.setParams({ tab });
  const [menu, setMenu] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [rows, setRows] = useState<any[]>([]),
    [page, setPage] = useState(1),
    [pages, setPages] = useState(1),
    [q, setQ] = useState(""),
    [filter, setFilter] = useState(""),
    [summary, setSummary] = useState<any>(null),
    [detail, setDetail] = useState<any>(null);
  const [step, setStep] = useState(1),
    [customer, setCustomer] = useState<any>(null),
    [name, setName] = useState(""),
    [phone, setPhone] = useState(""),
    [services, setServices] = useState<Service[]>([]),
    [selected, setSelected] = useState<Service | null>(null),
    [qty, setQty] = useState(""),
    [lines, setLines] = useState<Line[]>([]),
    [notes, setNotes] = useState(""),
    [paid, setPaid] = useState("0"),
    [method, setMethod] = useState("CASH");
  const [customerMode, setCustomerMode] = useState<CustomerMode>("existing");
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [discountType, setDiscountType] = useState("");
  const [discountValue, setDiscountValue] = useState("0");
  const [discountReason, setDiscountReason] = useState("");
  const [notifyOrder, setNotifyOrder] = useState(true);
  const [notifyAdvance, setNotifyAdvance] = useState(true);
  const [notifyInvoice, setNotifyInvoice] = useState(true);
  const [notifyPayment, setNotifyPayment] = useState(true);
  const [notifyStatus, setNotifyStatus] = useState(true);
  const [nextStatus, setNextStatus] = useState("");
  const [statusNote, setStatusNote] = useState("");
  function resetDraft() {
    setStep(1); setLines([]); setCustomer(null); setCustomerMode("existing");
    setName(""); setPhone(""); setNotes(""); setPaid("0"); setMethod("CASH");
    setSelected(null); setQty(""); setDiscountType(""); setDiscountValue("0");
    setDiscountReason(""); setNotifyOrder(true); setNotifyAdvance(true);
    setNotifyInvoice(true); setNotifyPayment(true); setNotifyStatus(true);
    setNextStatus(""); setStatusNote(""); setAddingCustomer(false);
    setServices([]); setQ(""); setPage(1);
  }
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [tab, menu, step, detail?.id]);
  const guard = useRef(false),
    generation = useRef(0);
  async function act(fn: () => Promise<void>) {
    if (guard.current) return;
    guard.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Tindakan belum berhasil");
    } finally {
      setBusy(false);
      guard.current = false;
    }
  }
  async function identity() {
    const u = await request<User>("/api/auth/me");
    if (u.role === "PARTNER") {
      await logout();
      throw new Error(
        "Aplikasi ini untuk staf internal. Gunakan portal mitra.",
      );
    }
    setUser(u);
  }
  useEffect(() => {
    onExpired(() => {
      setUser(null);
      setDetail(null);
      setRows([]);
      resetDraft();
      setLines([]);
      setCustomer(null);
      setName("");
      setPhone("");
      setPassword("");
    });
    act(identity).finally(() => setBoot(false));
  }, []);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (detail) {
        setDetail(null);
        return true;
      }
      if (tab === "Kasir" && step > 1) {
        setStep(step - 1);
        return true;
      }
      if (tab !== "Beranda") {
        setTab("Beranda");
        setMenu("");
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [detail, tab, step]);
  const endpoint =
    tab === "Kasir"
      ? ""
      : tab === "Beranda" || tab === "Pesanan"
        ? "/api/orders"
        : menu;
  async function load() {
    if (!user || !endpoint) return;
    const id = ++generation.current;
    try {
      setError("");
      const data = await request(
        `${endpoint}?page=${page}&pageSize=20&q=${encodeURIComponent(q)}${endpoint === "/api/orders" ? `&summary=1&status=${filter}` : ""}`,
      );
      if (id !== generation.current) return;
      setRows(data.rows || (Array.isArray(data) ? data : []));
      setPages(data.pageCount || Math.max(1, Math.ceil((data.total || 0) / (data.pageSize || 20))));
      if (data.summary) setSummary(data.summary);
    } catch (e) {
      if (id === generation.current) setError((e as Error).message);
    }
  }
  useEffect(() => {
    setRows([]);
    const t = setTimeout(load, 300);
    return () => {
      clearTimeout(t);
      generation.current++;
    };
  }, [user, endpoint, page, q, filter]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && user)
        void act(async () => {
          await identity();
          await load();
        });
    });
    return () => sub.remove();
  }, [user, endpoint, page, q, filter]);
  const basePreview = computeOrderTotals({ items: lines });
  const discount = checkoutDiscount(discountType, discountValue, discountReason, basePreview.subtotal);
  const preview = computeOrderTotals({ items: lines, discount: discount.value });
  const allowedStatuses = detail && user ? ORDER_STATUSES.filter(st => st !== "CANCELLED" && canTransition(detail.status, st, user.role)) : [];
  async function openOrder(id: string) {
    await act(async () => {
      setDetail(await request("/api/orders/" + id));
      setPaid("0");
      setNextStatus("");
      setStatusNote("");
    });
  }
  function nav(t: string) {
    setTab(t);
    setMenu("");
    setDetail(null);
    setQ("");
    setPage(1);
    setFilter("");
    setAddingCustomer(false);
    if (t === "Kasir" && can(user?.role, "orders.create"))
      void act(async () => {
        const data = await request("/api/services?status=active&pageSize=100");
        setServices(data.rows);
      });
  }
  async function save() {
    await act(async () => {
      if (discount.error) throw new Error(discount.error);
      const result = await writeOnce("/api/orders", {
        type: "RETAIL",
        customerId: customer?.id,
        customerName: customer ? null : name,
        customerPhone: customer ? null : phone.trim() || null,
        items: lines,
        notes,
        discountType: discount.value?.type || null,
        discountValue: discount.value?.value || 0,
        discountReason: discountReason.trim(),
        sendNotification: notifyOrder,
        ...(Number(paid) > 0
          ? { advancePayment: { amount: Number(paid), method, sendNotification: notifyAdvance } }
          : {}),
      });
      setDetail(result.order);
      setLines([]);
      setStep(1);
      setCustomer(null);
      setName("");
      setPhone("");
      setNotes("");
      setPaid("0");
      setCustomerMode("existing");
      setDiscountType("");
      setDiscountValue("0");
      setDiscountReason("");
      setSelected(null);
      setQty("");
      setTab("Pesanan");
      Alert.alert("Berhasil", "Pesanan berhasil disimpan" + notificationFeedback(result.notification, notifyOrder) + notificationFeedback(result.paymentNotification, Number(paid) > 0 && notifyAdvance, "Pembayaran"));
      await load();
    });
  }
  const confirm = (title: string, fn: () => void) =>
    Alert.alert("Konfirmasi", title, [
      { text: "Kembali", style: "cancel" },
      { text: "Ya, lanjutkan", onPress: fn },
    ]);
  if (boot)
    return (
      <SafeAreaView style={s.safe}>
        <ActivityIndicator size="large" color={c.primary} />
      </SafeAreaView>
    );
  return (
    <SafeAreaView style={s.safe}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={s.header}>
          <Brand />
          {user && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Buka menu akun"
              onPress={() => nav("Menu")}
              style={s.avatar}
            >
              <Text
                style={{ color: c.primary, fontSize: 18, fontWeight: "700" }}
              >
                {user.name.slice(0, 1).toUpperCase()}
              </Text>
            </Pressable>
          )}
        </View>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
        >
          <SoftScene
            sceneKey={`${tab}:${menu}:${step}:${detail?.id || ""}:${!!user}`}
          >
            {!!error && (
              <Card>
                <Text
                  accessibilityRole="alert"
                  style={{ color: c.error, fontSize: 16 }}
                >
                  {error}
                </Text>
                <Button
                  title="Coba Lagi"
                  disabled={busy}
                  onPress={() => void act(user ? load : identity)}
                />
              </Card>
            )}
            {busy && (
              <ActivityIndicator
                accessibilityLabel="Sedang memproses"
                color={c.primary}
              />
            )}
            {!user ? (
              <View style={{ gap: 12, paddingTop: 18 }}>
                <View style={s.loginIntro}>
                  <View style={s.loginMark}>
                    <Icon name="washer" size={48} color={c.primary} />
                  </View>
                  <Text style={s.loginTitle}>
                    {"Hari yang rapi,\ndimulai di sini."}
                  </Text>
                  <Text style={s.muted}>
                    Masuk untuk mengelola pekerjaan laundry Anda.
                  </Text>
                </View>
                <Field label="Email" value={email} onChangeText={setEmail} />
                <Field
                  label="Kata sandi"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                />
                <Button
                  primary
                  title="Masuk"
                  disabled={busy || !email || !password}
                  onPress={() =>
                    void act(async () => {
                      await request("/api/auth/login", "POST", {
                        email,
                        password,
                      });
                      setPassword("");
                      await identity();
                    })
                  }
                />
              </View>
            ) : detail ? (
              <>
                <Button
                  title="‹ Kembali ke daftar"
                  onPress={() => setDetail(null)}
                />
                <Card>
                  <Text style={s.title}>{detail.orderNo}</Text>
                  <Text style={s.label}>
                    {detail.customer?.name || detail.partner?.name}
                  </Text>
                  <Text style={s.body}>
                    {(ORDER_STATUS_LABELS as any)[detail.status]}
                  </Text>
                  <Text style={s.body}>
                    {(PAYMENT_STATUS_LABELS as any)[detail.paymentStatus]}
                  </Text>
                  {detail.items?.map((i: any) => (
                    <Text key={i.id} style={s.body}>
                      {i.serviceName} • {i.quantity} {i.serviceUnit} •{" "}
                      {money(i.lineTotal)}
                    </Text>
                  ))}
                  <Text style={s.title}>{money(detail.total)}</Text>
                  {detail.discountAmount > 0 && <Text style={s.body}>Diskon {detail.discountType === "PERCENT" ? `${detail.discountValue}% · ` : ""}−{money(detail.discountAmount)}</Text>}
                  <Text style={s.body}>
                    Dibayar {money(detail.paidAmount)} · Sisa{" "}
                    {money(detail.dueAmount)}
                  </Text>
                  <Text style={s.body}>{detail.notes}</Text>
                </Card>
                {!detail.invoice && can(user.role, "invoices.view") && (
                  <Card>
                  <NotificationToggle value={notifyInvoice} onChange={setNotifyInvoice} disabled={busy} label="Kirim WhatsApp invoice" />
                  <Button
                    title="Terbitkan invoice"
                    disabled={busy}
                    onPress={() =>
                      confirm(
                        "Terbitkan invoice untuk pesanan ini?",
                        () =>
                          void act(async () => {
                            const result = await request(
                              `/api/orders/${detail.id}/invoice`,
                              "POST",
                              { sendNotification: notifyInvoice },
                            );
                            setDetail(
                              await request("/api/orders/" + detail.id),
                            );
                            Alert.alert("Invoice diterbitkan", notificationFeedback(result.notification, notifyInvoice) || "Invoice tersimpan.");
                          }),
                      )
                    }
                  />
                  </Card>
                )}
                {detail.invoice && can(user.role, "invoices.view") && (
                  <Card>
                    <Text style={s.title}>
                      Invoice {detail.invoice.invoiceNo}
                    </Text>
                    <Button title="Simpan / bagikan PDF" disabled={busy} onPress={() => void act(async () => { await exportInvoicePdf(detail.invoice.id, detail.invoice.invoiceNo); })} />
                    <NotificationToggle value={notifyInvoice} onChange={setNotifyInvoice} disabled={busy} label="Kirim WhatsApp invoice" />
                    <Button title="Kirim invoice WhatsApp" disabled={busy || !notifyInvoice}
                      onPress={() => confirm("Kirim invoice ini melalui WhatsApp?", () => void act(async () => {
                        const result = await request(`/api/invoices/${detail.invoice.id}/send`, "POST", {});
                        Alert.alert("Notifikasi invoice", notificationFeedback(result.notification, true));
                      }))} />
                    <Button
                      title="Bagikan ringkasan"
                      onPress={() =>
                        void Share.share({
                          message: `BUNA Laundry\nInvoice ${detail.invoice.invoiceNo}\n${detail.orderNo}\nTotal ${money(detail.total)}\nDibayar ${money(detail.paidAmount)}\nSisa ${money(detail.dueAmount)}`,
                        })
                      }
                    />
                  </Card>
                )}
                {can(user.role, "payments.create") && detail.dueAmount > 0 && (
                  <Card>
                    <Text style={s.title}>Catat pembayaran</Text>
                    <Field
                      label="Jumlah dibayar (Rp)"
                      value={paid}
                      onChangeText={setPaid}
                      numeric
                    />
                    {PAYMENT_METHODS.map((m) => (
                      <ChoiceRow
                        key={m.value}
                        title={m.label}
                        selected={method === m.value}
                        onPress={() => setMethod(m.value)}
                        icon="wallet"
                      />
                    ))}
                    <NotificationToggle value={notifyPayment} onChange={setNotifyPayment} disabled={busy} label="Kirim WhatsApp konfirmasi pembayaran" />
                    <Button
                      primary
                      title="Konfirmasi pembayaran"
                      disabled={
                        busy ||
                        !Number.isInteger(Number(paid)) ||
                        Number(paid) <= 0 ||
                        Number(paid) > detail.dueAmount
                      }
                      onPress={() =>
                        confirm(
                          `Catat pembayaran ${money(Number(paid))}?`,
                          () =>
                            void act(async () => {
                              const result = await writeOnce(
                                `/api/orders/${detail.id}/payments`,
                                { amount: Number(paid), method, sendNotification: notifyPayment },
                              );
                              setDetail(result.order);
                              setPaid("0");
                              Alert.alert(
                                "Berhasil",
                                "Pembayaran berhasil dicatat" + notificationFeedback(result.notification, notifyPayment),
                              );
                            }),
                        )
                      }
                    />
                  </Card>
                )}
                {can(user.role, "orders.status") && allowedStatuses.length > 0 && (
                  <Card>
                    <Text style={s.title}>Ubah status</Text>
                    <Dropdown label="Status baru" value={nextStatus} options={allowedStatuses.map(st => ({value: st, label: ORDER_STATUS_LABELS[st]}))} onChange={setNextStatus} disabled={busy} />
                    <Field label="Catatan perubahan status" value={statusNote} onChangeText={setStatusNote} />
                    <NotificationToggle value={notifyStatus} onChange={setNotifyStatus} disabled={busy} label="Kirim WhatsApp perubahan status" />
                    <Text style={s.muted}>WhatsApp mengikuti template status dan pengaturan notifikasi pada web.</Text>
                      <Button
                        primary
                        title="Simpan status"
                        disabled={busy || !allowedStatuses.some(st => st === nextStatus) || statusNote.length > 240}
                        onPress={() =>
                          confirm(
                            `Ubah menjadi ${ORDER_STATUS_LABELS[nextStatus as keyof typeof ORDER_STATUS_LABELS]}?`,
                            () =>
                              void act(async () => {
                                const result = await request(
                                  `/api/orders/${detail.id}/status`,
                                  "PATCH",
                                  { status: nextStatus, note: statusNote.trim(), notify: notifyStatus },
                                );
                                setDetail(result.order);
                                setNextStatus("");
                                setStatusNote("");
                                Alert.alert("Status diperbarui", notifyStatus && !["READY", "DELIVERING", "COMPLETED"].includes(nextStatus) ? "Perubahan tersimpan. Status ini tidak memiliki template WhatsApp." : notificationFeedback(result.notification, notifyStatus) || "Perubahan tersimpan.");
                              }),
                          )
                        }
                      />
                  </Card>
                )}
              </>
            ) : tab === "Beranda" ? (
              <Home
                name={user.name}
                summary={summary}
                orders={rows}
                canCreate={can(user.role, "orders.create")}
                onNew={() => nav("Kasir")}
                onOrders={(f) => {
                  nav("Pesanan");
                  setFilter(f || "");
                }}
                onOpen={(id) => void openOrder(id)}
                onRefresh={() => void act(load)}
                shortcuts={[
                  ["customers", "Pelanggan", "customers.view"],
                  ["services", "Layanan", "services.view"],
                  ["invoices", "Invoice", "invoices.view"],
                ]
                  .filter(([, , permission]) =>
                    user.permissions.includes(permission),
                  )
                  .map(([path, title]) => ({
                    title,
                    artIndex: menuArtIndex[path],
                    onPress: () => {
                      nav("Menu");
                      setMenu("/api/" + path);
                    },
                  }))}
              />
            ) : tab === "Kasir" ? (
              can(user.role, "orders.create") ? (
                <>
                  <Text style={s.title}>Transaksi baru</Text>
                  <Steps step={step} />
                  {step > 1 && (
                    <Button
                      title="‹ Langkah sebelumnya"
                      onPress={() => setStep(step - 1)}
                    />
                  )}
                  {step === 1 ? (
                    <>
                      <CustomerPicker value={customer} mode={customerMode} disabled={busy}
                        onModeChange={(mode) => { if (mode === customerMode) return; setCustomerMode(mode); setCustomer(null); setName(""); setPhone(""); }}
                        onSelect={(row) => { setCustomer(row); setName(row.name); setPhone(row.phone || ""); }} />
                      {customerMode === "new" && <Card>
                        <Text style={s.label}>Pelanggan baru</Text>
                        <Field label="Nama pelanggan" value={name} onChangeText={setName} />
                        <Field label="Nomor WhatsApp / telepon" value={phone} onChangeText={setPhone} />
                        <Text style={s.muted}>Pelanggan disimpan bersama pesanan saat transaksi dikonfirmasi.</Text>
                      </Card>}
                      <Button
                        primary
                        title="Lanjut pilih layanan"
                        disabled={busy || (customerMode === "existing" ? !customer : name.trim().length < 2 || name.trim().length > 120 || (!!phone.trim() && !/^[\d+()\-\s]{6,24}$/.test(phone.trim())))}
                        onPress={() => setStep(2)}
                      />
                    </>
                  ) : step === 2 ? (
                    <>
                      <Text style={s.muted}>
                        Pilih layanan yang dibutuhkan pelanggan.
                      </Text>
                      {services.map((service) => (
                        <ChoiceRow
                          key={service.id}
                          title={service.name}
                          subtitle={`${money(service.price)} / ${service.unit}`}
                          selected={selected?.id === service.id}
                          icon="washer"
                          onPress={() => setSelected(service)}
                        />
                      ))}
                      <QuantityInput
                        unit={selected?.unit || "KG"}
                        value={qty}
                        onChangeText={setQty}
                      />
                      <Button
                        primary
                        title="Tambah layanan"
                        disabled={
                          !selected ||
                          !Number.isFinite(Number(qty.replace(",", "."))) ||
                          Number(qty.replace(",", ".")) <= 0
                        }
                        onPress={() => {
                          if (selected) {
                            setLines([
                              ...lines,
                              {
                                serviceId: selected.id,
                                serviceName: selected.name,
                                serviceUnit: selected.unit,
                                unitPrice: selected.price,
                                quantity: Number(qty.replace(",", ".")),
                                treatments: [],
                              },
                            ]);
                            setQty("");
                          }
                        }}
                      />
                      {lines.map((l, i) => (
                        <Card key={i}>
                          <Text style={s.body}>
                            {l.serviceName} · {l.quantity} {l.serviceUnit}
                          </Text>
                          <Button
                            title="Hapus item"
                            onPress={() =>
                              setLines(lines.filter((_, j) => i !== j))
                            }
                          />
                        </Card>
                      ))}
                      <Field
                        label="Catatan pesanan"
                        value={notes}
                        onChangeText={setNotes}
                      />
                      <Button
                        primary
                        title="Lanjut pembayaran"
                        disabled={!lines.length}
                        onPress={() => setStep(3)}
                      />
                    </>
                  ) : (
                    <>
                      <Card>
                        <Text style={s.title}>Diskon</Text>
                        <Dropdown label="Jenis diskon" value={discountType}
                          options={[{value: "", label: "Tanpa diskon"}, {value: "PERCENT", label: "Persen (%)"}, {value: "FIXED", label: "Nominal (Rp)"}]}
                          onChange={setDiscountType} disabled={busy} />
                        {!!discountType && <>
                          <Field label={discountType === "PERCENT" ? "Diskon (%)" : "Diskon (Rp)"} value={discountValue} onChangeText={setDiscountValue} numeric />
                          <Field label="Alasan diskon" value={discountReason} onChangeText={setDiscountReason} />
                          <Text style={s.muted}>Batas diskon dan persetujuan mengikuti aturan akun di server.</Text>
                        </>}
                        {!!discount.error && <Text accessibilityRole="alert" style={{color: c.error}}>{discount.error}</Text>}
                      </Card>
                      <Card>
                        <Text style={s.title}>{name}</Text>
                        {lines.map((l, i) => (
                          <Text key={i} style={s.body}>
                            {l.serviceName} · {l.quantity} {l.serviceUnit}
                          </Text>
                        ))}
                        <Text style={s.title}>
                          Estimasi {money(preview.total)}
                        </Text>
                        <Text style={s.body}>Subtotal {money(preview.subtotal)}</Text>
                        {preview.discountAmount > 0 && <Text style={s.body}>Diskon −{money(preview.discountAmount)}</Text>}
                        <Text style={s.muted}>
                          Jumlah akhir ditentukan server saat disimpan.
                        </Text>
                      </Card>
                      {can(user.role, "payments.create") && (
                        <>
                          <Field
                            label="Bayar sekarang (Rp), isi 0 bila belum bayar"
                            value={paid}
                            onChangeText={setPaid}
                            numeric
                          />
                          {PAYMENT_METHODS.map((m) => (
                            <ChoiceRow
                              key={m.value}
                              title={m.label}
                              selected={method === m.value}
                              onPress={() => setMethod(m.value)}
                              icon="wallet"
                            />
                          ))}
                          {Number(paid) > 0 && <NotificationToggle value={notifyAdvance} onChange={setNotifyAdvance} disabled={busy} label="Kirim WhatsApp konfirmasi uang muka" />}
                        </>
                      )}
                      <NotificationToggle value={notifyOrder} onChange={setNotifyOrder} disabled={busy} label="Kirim WhatsApp pesanan baru" />
                      <Button
                        primary
                        title="Simpan pesanan"
                        disabled={
                          busy ||
                          !!discount.error ||
                          !Number.isInteger(Number(paid)) ||
                          Number(paid) < 0 ||
                          Number(paid) > preview.total
                        }
                        onPress={() =>
                          confirm("Simpan pesanan ini?", () => void save())
                        }
                      />
                    </>
                  )}
                </>
              ) : (
                <Text style={s.body}>Anda tidak memiliki akses kasir.</Text>
              )
            ) : tab === "Pesanan" || menu ? (
              <>
                <Text style={s.title}>
                  {tab === "Pesanan"
                    ? "Pesanan"
                    : (
                        {
                          "/api/customers": "Pelanggan",
                          "/api/services": "Layanan & harga",
                          "/api/partners": "Mitra",
                          "/api/invoices": "Invoice",
                          "/api/payments": "Pembayaran",
                          "/api/expenses": "Pengeluaran",
                          "/api/targets": "Target",
                          "/api/users": "Karyawan",
                          "/api/audit": "Riwayat aktivitas",
                        } as Record<string, string>
                      )[menu] || "Menu"}
                </Text>
                {menu === "/api/customers" && can(user.role, "customers.manage") && (
                  addingCustomer ? <CustomerForm onCancel={() => setAddingCustomer(false)} onSaved={() => { setAddingCustomer(false); setQ(""); setPage(1); void act(load); }} />
                    : <Button primary title="+ Tambah pelanggan" disabled={busy} onPress={() => setAddingCustomer(true)} />
                )}
                <Field
                  label="Cari"
                  value={q}
                  onChangeText={(v) => {
                    setQ(v);
                    setPage(1);
                  }}
                />
                {tab === "Pesanan" && (
                  <ScrollView horizontal>
                    {[
                      ["", "Semua"],
                      ["active", "Diproses"],
                      ["READY", "Siap diambil"],
                      ["unpaid", "Belum lunas"],
                    ].map(([v, l]) => (
                      <Chip
                        key={v}
                        selected={filter === v}
                        label={l}
                        onPress={() => {
                          setFilter(v);
                          setPage(1);
                        }}
                      />
                    ))}
                  </ScrollView>
                )}
                {rows.length === 0 && (
                  <Card>
                    <Text style={s.body}>
                      Belum ada data untuk ditampilkan.
                    </Text>
                  </Card>
                )}
                {rows.map((row) =>
                  row.orderNo ? (
                    <OrderCard
                      key={row.id}
                      order={row}
                      onPress={() => void openOrder(row.id)}
                    />
                  ) : (
                    <Card key={row.id}>
                      <Text style={s.title}>
                        {row.orderNo ||
                          row.name ||
                          row.invoiceNo ||
                          row.receiptNo ||
                          row.description ||
                          row.action}
                      </Text>
                      <Text style={s.body}>
                        {row.customer?.name ||
                          row.partner?.name ||
                          row.customerName || row.partnerName ||
                          row.phone ||
                          ""}
                      </Text>
                      {row.total !== undefined && (
                        <Text style={s.body}>{money(row.total)}</Text>
                      )}
                      {menu === "/api/invoices" && row.order && <Text style={s.body}>Total {money(row.order.total)} · Sisa {money(row.order.dueAmount)}</Text>}
                      {row.price !== undefined && (
                        <Text style={s.body}>
                          {money(row.price)}/{row.unit}
                        </Text>
                      )}
                      {row.status && (
                        <Text style={s.body}>
                          {(ORDER_STATUS_LABELS as any)[row.status] ||
                            row.status}
                        </Text>
                      )}
                      {row.paymentStatus && (
                        <Text style={s.body}>
                          {(PAYMENT_STATUS_LABELS as any)[row.paymentStatus]}
                        </Text>
                      )}
                      {menu === "/api/invoices" && can(user.role, "invoices.view") && <>
                        <Button title="Simpan / bagikan PDF" disabled={busy} onPress={() => void act(async () => { await exportInvoicePdf(row.id, row.invoiceNo); })} />
                        <Button title="Lihat pesanan invoice" disabled={busy || !row.order?.id} onPress={() => void openOrder(row.order.id)} />
                      </>}
                      {row.orderNo && (
                        <Button
                          title="Lihat detail"
                          onPress={() => void openOrder(row.id)}
                        />
                      )}
                    </Card>
                  ),
                )}
                <Text style={s.body}>
                  Halaman {page} dari {pages}
                </Text>
                <Button
                  title="Sebelumnya"
                  disabled={page === 1}
                  onPress={() => setPage(page - 1)}
                />
                <Button
                  title="Berikutnya"
                  disabled={page >= pages}
                  onPress={() => setPage(page + 1)}
                />
                <Button title="Segarkan" onPress={() => void act(load)} />
              </>
            ) : (
              <>
                <Text style={s.title}>Ruang kerja.</Text>
                <Text style={s.muted}>BunaLaundry App · Versi 2.1</Text>
                <Text style={s.muted}>
                  Semua kebutuhan laundry, dalam satu tempat.
                </Text>
                {[
                  ["customers", "Pelanggan", "customers.view"],
                  ["services", "Layanan dan harga", "services.view"],
                  ["partners", "Mitra", "partners.view"],
                  ["invoices", "Invoice", "invoices.view"],
                  ["payments", "Riwayat pembayaran", "payments.create"],
                  ["expenses", "Pengeluaran", "expenses.manage"],
                  ["targets", "Target pendapatan", "targets.view"],
                  ["users", "Karyawan", "users.manage"],
                  ["audit", "Riwayat aktivitas", "audit.view"],
                ]
                  .filter(([, , perm]) => user.permissions.includes(perm))
                  .map(([path, label]) => (
                    <MenuRow
                      key={path}
                      artIndex={menuArtIndex[path]}
                      icon={
                        ["customers", "partners", "users"].includes(path)
                          ? "users"
                          : ["payments", "expenses", "targets"].includes(path)
                            ? "wallet"
                            : "orders"
                      }
                      title={label}
                      onPress={() => {
                        setMenu("/api/" + path);
                        setPage(1);
                        setQ("");
                      }}
                    />
                  ))}
                <Button
                  title="Keluar akun"
                  disabled={busy}
                  onPress={() =>
                    confirm(
                      "Keluar dari akun ini?",
                      () =>
                        void act(async () => {
                          await logout();
                          resetDraft();
                          setUser(null);
                          setDetail(null);
                          setRows([]);
                          setLines([]);
                          setName("");
                          setPhone("");
                          setCustomer(null);
                        }),
                    )
                  }
                />
              </>
            )}
          </SoftScene>
        </ScrollView>
        {user && <BottomBar tab={tab} onChange={nav} />}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
      <OpeningSplash />
    </SafeAreaProvider>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  header: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 16,
    backgroundColor: "#E4EDFA",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 23,
    fontWeight: "700",
    letterSpacing: -0.8,
    color: c.text,
    marginBottom: 8,
  },
  label: { fontSize: 14, fontWeight: "600", color: c.text, marginBottom: 6 },
  body: { fontSize: 15, color: c.text, lineHeight: 23, marginBottom: 4 },
  muted: { fontSize: 14, color: c.muted, lineHeight: 21 },
  content: { paddingHorizontal: 18, paddingTop: 6, gap: 12, paddingBottom: 24 },
  card: {
    padding: 14,
    backgroundColor: c.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.border,
    gap: 10,
  },
  input: {
    minHeight: 48,
    fontSize: 16,
    color: c.text,
    backgroundColor: "#F7F9FB",
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  button: {
    minHeight: 48,
    backgroundColor: "white",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: c.border,
    justifyContent: "center",
    alignItems: "center",
    marginVertical: 3,
  },
  primaryButton: { backgroundColor: c.primary, borderColor: c.primary },
  buttonText: {
    fontSize: 15,
    fontWeight: "600",
    color: c.primary,
    textAlign: "center",
  },
  loginIntro: { paddingTop: 12, paddingBottom: 20, gap: 16 },
  loginMark: {
    width: 86,
    height: 86,
    borderRadius: 28,
    backgroundColor: c.light,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  loginTitle: {
    fontSize: 34,
    lineHeight: 41,
    fontWeight: "600",
    letterSpacing: -1.2,
    color: c.text,
  },
});
