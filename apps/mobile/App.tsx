import { Touch, SoftScene } from "./src/components/Touch";
import { menuArtIndex } from "./src/components/Artwork";
import { OpeningSplash } from "./src/components/OpeningSplash";
import { CustomerPicker, type CustomerMode } from "./src/components/CustomerPicker";
import { ManagementScreen } from "./src/screens/ManagementScreen";
import { PartnerOperations, type IntakeOrderPrefill } from "./src/screens/PartnerOperations";
import { PartnerInvoicesScreen } from "./src/screens/PartnerInvoicesScreen";
import {OrderEditor} from "./src/screens/OrderEditor";
import { RevenueDashboard } from "./src/components/RevenueDashboard";
import { RecordPicker } from "./src/components/RecordPicker";
import {intakeCheckoutLine} from "./src/intake-checkout";
import {formatDateTime} from "./src/format";
import { Dropdown, NotificationToggle } from "./src/components/FormControls";
import { exportInvoicePdf, printInvoicePdf } from "./src/invoice-export";
import { checkoutDiscount, notificationFeedback } from "./src/checkout";
import {
  Brand,
  QuantityInput,
  Icon,
  BottomBar,
  ChoiceRow,
  Chip,
  Steps,
  OrderCard,
  MenuRow,
} from "./src/components/OperationalUI";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState, useEffect, useRef, useCallback } from "react";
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
  categoryId?: string | null;
  weightKg?: number | null;
  note?: string;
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
  const [storedRows, setRows] = useState<any[]>([]),
    [page, setPage] = useState(1),
    [pages, setPages] = useState(1),
    [q, setQ] = useState(""),
    [filter, setFilter] = useState(""),
    [detail, setDetail] = useState<any>(null);
  const [rowsKey, setRowsKey] = useState("");
  const [step, setStep] = useState(1),
    [customer, setCustomer] = useState<any>(null),
    [name, setName] = useState(""),
    [phone, setPhone] = useState(""),
    [selected, setSelected] = useState<Service | null>(null),
    [qty, setQty] = useState(""),
    [lines, setLines] = useState<Line[]>([]),
    [notes, setNotes] = useState(""),
    [paid, setPaid] = useState("0"),
    [method, setMethod] = useState("CASH");
  const [customerMode, setCustomerMode] = useState<CustomerMode>("existing");
  const [payFull, setPayFull] = useState(false);
  const [orderType,setOrderType] = useState("RETAIL");
  const [partner,setPartner] = useState<any>(null);
  const [intake,setIntake] = useState<IntakeOrderPrefill|null>(null);
  const [catalog,setCatalog] = useState<any>(null);
  const [editingOrder,setEditingOrder] = useState(false);
  const [cancelReason,setCancelReason] = useState("");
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
    setNextStatus(""); setStatusNote(""); setPayFull(false);
    setOrderType("RETAIL");setPartner(null);setIntake(null);setCatalog(null);setEditingOrder(false);setCancelReason("");
    setQ(""); setPage(1);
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
  async function identity(isActive: () => boolean = () => true) {
    const u = await request<User>("/api/auth/me");
    if (!isActive()) return;
    if (u.role === "PARTNER") {
      await logout();
      throw new Error(
        "Aplikasi ini untuk staf internal. Gunakan portal mitra.",
      );
    }
    if (isActive()) setUser(u);
  }
  useEffect(() => {
    let active = true;
    onExpired(() => {
      if (!active) return;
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
    const timer = setTimeout(() => {
      void identity(() => active)
        .catch((reason: unknown) => {
          if (active) setError(reason instanceof Error ? reason.message : "Sesi belum dapat diperiksa.");
        })
        .finally(() => {
          if (active) setBoot(false);
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
      onExpired(() => {});
    };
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
  const managed = ["/api/customers","/api/services","/api/treatments","/api/partners","/api/expenses","/api/targets","/api/users","/api/partner-ops","/api/partner-invoices"].includes(menu);
  const endpoint =
    tab === "Kasir" || tab === "Beranda" || (tab === "Menu" && managed)
      ? ""
      : tab === "Beranda" || tab === "Pesanan"
        ? "/api/orders"
        : menu;
  const expectedRowsKey = JSON.stringify([endpoint, page, q, filter, user?.role]);
  const rows = rowsKey === expectedRowsKey ? storedRows : [];
  const invalidateLoad = useCallback(() => {
    generation.current += 1;
  }, []);
  const load = useCallback(async () => {
    if (!user || !endpoint) return;
    const id = ++generation.current;
    try {
      setError("");
      const data = await request(
        `${endpoint}?page=${page}&pageSize=10&q=${encodeURIComponent(q)}${endpoint === "/api/orders" ? `&status=${filter}` : ""}`,
      );
      if (id !== generation.current) return;
      setRows(data.rows || (Array.isArray(data) ? data : []));
      setRowsKey(expectedRowsKey);
      setPages(data.pageCount || Math.max(1, Math.ceil((data.total || 0) / (data.pageSize || 10))));
    } catch (e) {
      if (id === generation.current) setError((e as Error).message);
    }
  }, [user, endpoint, page, q, filter, expectedRowsKey]);
  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 300);
    return () => {
      clearTimeout(t);
      invalidateLoad();
    };
  }, [load, invalidateLoad]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && user)
        void act(async () => {
          await identity();
          await load();
        });
    });
    return () => sub.remove();
  }, [user, load]);
  const basePreview = computeOrderTotals({ items: lines, ...catalog?.defaults });
  const discount = checkoutDiscount(discountType, discountValue, discountReason, basePreview.subtotal);
  const preview = computeOrderTotals({ items: lines, ...catalog?.defaults, discount: discount.value });
  const enteredPayment = payFull ? Number(detail ? detail.dueAmount : preview.total) : Number(paid);
  const allowedStatuses = detail && user ? ORDER_STATUSES.filter(st => st !== "CANCELLED" && canTransition(detail.status, st, user.role)) : [];
  async function openOrder(id: string) {
    await act(async () => {
      setDetail(await request("/api/orders/" + id));
      setPaid("0");
      setPayFull(false);setEditingOrder(false);setCancelReason("");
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
    setNextStatus("");setStatusNote("");setPayFull(false);
    setEditingOrder(false);setCancelReason("");
    if(t === "Kasir")setCatalog(null);
  }
  useEffect(()=>{
    if(!user || tab!=="Kasir" || catalog || !can(user.role,"orders.create"))return;
    let active=true;
    void request(`/api/mobile/catalog${orderType === "PARTNER" && partner ? `?partnerId=${partner.id}` : ""}`).then(data=>{if(active)setCatalog(data);}).catch(e=>{if(active)setError(e.message);});
    return ()=>{active=false;};
  },[user,tab,catalog,orderType,partner]);
  function fromIntake(prefill:IntakeOrderPrefill){
    const start=()=>void act(async()=>{
      const data=await request(`/api/mobile/catalog?partnerId=${encodeURIComponent(prefill.partnerId)}`);
      const draft=await Promise.all(prefill.items.map(async row=>{const result=await request(`/api/services?status=active&pageSize=100&q=${encodeURIComponent(row.itemName)}`);const match=result.rows.find((service:Service)=>service.name.trim().toLowerCase()===row.itemName.trim().toLowerCase());return intakeCheckoutLine(row,match,data.prices);}));
      setTab("Kasir");setMenu("");setDetail(null);setOrderType("PARTNER");setPartner(data.partner);setCatalog(data);setIntake(prefill);setLines(draft);setStep(2);setPaid("0");setPayFull(false);setDiscountType("");setDiscountValue("0");setNotes(`Dari intake ${prefill.intakeBatchNo}`);
    });
    if(lines.length) confirm("Ganti draft Kasir dengan barang dari intake ini?",start);else start();
  }
  function changeOrderType(value:string){
    if(value===orderType)return;
    const change=()=>{setOrderType(value);setLines([]);setPartner(null);setIntake(null);setCustomer(null);setName("");setPhone("");setCatalog(null);};
    if(lines.length)confirm("Mengganti tipe pesanan akan mengosongkan item draft. Lanjutkan?",change);else change();
  }
  async function save() {
    await act(async () => {
      if (discount.error) throw new Error(discount.error);
      if (!catalog || !lines.length || lines.some(line=>!line.serviceId||line.quantity<=0)) throw new Error("Lengkapi pilihan layanan sebelum menyimpan.");
      const result = await writeOnce("/api/orders", {
        type: orderType,
        partnerId: orderType === "PARTNER" ? partner?.id : null,
        intakeBatchId: intake?.intakeBatchId || null,
        customerId: orderType === "RETAIL" ? customer?.id : null,
        customerName: orderType === "RETAIL" && !customer ? name : null,
        customerPhone: orderType === "RETAIL" && !customer ? phone.trim() || null : null,
        items: lines,
        notes,
        ...catalog.defaults,
        discountType: discount.value?.type || null,
        discountValue: discount.value?.value || 0,
        discountReason: discountReason.trim(),
        sendNotification: notifyOrder,
        ...(enteredPayment > 0
          ? { advancePayment: { amount: enteredPayment, method, sendNotification: notifyAdvance } }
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
      setPayFull(false);setIntake(null);setOrderType("RETAIL");setPartner(null);setCatalog(null);
      setCustomerMode("existing");
      setDiscountType("");
      setDiscountValue("0");
      setDiscountReason("");
      setSelected(null);
      setQty("");
      setTab("Pesanan");
      Alert.alert("Berhasil", "Pesanan berhasil disimpan" + notificationFeedback(result.notification, notifyOrder) + notificationFeedback(result.paymentNotification, enteredPayment > 0 && notifyAdvance, "Pembayaran"));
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
                  onPress={() => void act(user ? tab === "Kasir" ? async()=>setCatalog(await request(`/api/mobile/catalog${orderType === "PARTNER" && partner ? `?partnerId=${partner.id}` : ""}`)) : load : identity)}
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
            ) : editingOrder && detail ? (
              <OrderEditor order={detail} user={user} onCancel={()=>setEditingOrder(false)} onSaved={order=>{setDetail(order);setEditingOrder(false);setPaid("0");setPayFull(false);}}/>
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
                {can(user.role,"orders.edit") && detail.status!=="CANCELLED" && <Button title="Ubah pesanan" disabled={busy} onPress={()=>setEditingOrder(true)}/>}
                {can(user.role,"orders.cancel") && detail.status!=="CANCELLED" && (detail.status!=="COMPLETED" || ["OWNER","ADMIN"].includes(user.role)) && <Card>
                  <Text style={s.label}>Batalkan pesanan</Text><Field label="Alasan pembatalan" value={cancelReason} onChangeText={setCancelReason}/>
                  <Button title="Konfirmasi pembatalan" disabled={busy||cancelReason.trim().length<3||cancelReason.length>240} onPress={()=>confirm("Batalkan pesanan ini? Pembayaran yang sudah diterima tetap tercatat dan perlu ditinjau untuk refund.",()=>void act(async()=>{const result=await request(`/api/orders/${detail.id}/cancel`,"POST",{reason:cancelReason.trim()});setDetail(result.order);setCancelReason("");}))}/>
                </Card>}
                {can(user.role,"orders.delete") && detail.status==="CANCELLED" && Array.isArray(detail.payments) && detail.payments.length===0 && !detail.invoice && !detail.invoiceLinks?.length && <Button title="Hapus permanen pesanan kosong" disabled={busy} onPress={()=>confirm("Hapus permanen pesanan yang dibatalkan ini? Tindakan tidak dapat dibatalkan.",()=>void act(async()=>{await request(`/api/orders/${detail.id}`,"DELETE");setDetail(null);await load();}))}/>}
                {!detail.invoice && detail.type !== "PARTNER" && detail.status !== "CANCELLED" && can(user.role, "invoices.view") && (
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
                    <Button title="Print invoice" disabled={busy} onPress={() => void act(async()=>{await printInvoicePdf(detail.invoice.id,detail.invoice.invoiceNo);})}/>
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
                    <NotificationToggle label="Bayar lunas · isi seluruh sisa tagihan" value={payFull || (Number(paid) === detail.dueAmount && detail.dueAmount>0)} onChange={checked=>{setPayFull(checked);setPaid(checked?String(detail.dueAmount):"0");}} disabled={busy}/>
                    <Field
                      label="Jumlah dibayar (Rp)"
                      value={payFull?String(detail.dueAmount):paid}
                      onChangeText={value=>{setPayFull(false);setPaid(value);}}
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
                        !Number.isInteger(enteredPayment) ||
                        enteredPayment <= 0 ||
                        enteredPayment > detail.dueAmount
                      }
                      onPress={() =>
                        confirm(
                          `Catat pembayaran ${money(enteredPayment)}?`,
                          () =>
                            void act(async () => {
                              const result = await writeOnce(
                                `/api/orders/${detail.id}/payments`,
                                { amount: enteredPayment, method, sendNotification: notifyPayment },
                              );
                              setDetail(result.order);
                              setPaid("0");
                              setPayFull(false);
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
              <RevenueDashboard name={user.name} user={user} onNew={()=>nav("Kasir")} onOrders={f=>{nav("Pesanan");setFilter(f||"");}} onPartners={()=>{nav("Menu");setMenu("/api/partner-ops");}} />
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
                      <Dropdown label="Tipe pesanan" value={orderType} options={[{value:"RETAIL",label:"Pelanggan retail"},{value:"PARTNER",label:"Mitra / partner"}]} onChange={changeOrderType} disabled={busy}/>
                      {orderType === "PARTNER" ? <RecordPicker endpoint="/api/partners" label="Mitra" value={partner} extra="&status=ACTIVE" disabled={busy} onSelect={row=>{setPartner(row);setCatalog(null);}}/> : <>
                      <CustomerPicker value={customer} mode={customerMode} disabled={busy}
                        onModeChange={(mode) => { if (mode === customerMode) return; setCustomerMode(mode); setCustomer(null); setName(""); setPhone(""); }}
                        onSelect={(row) => { setCustomer(row); setName(row.name); setPhone(row.phone || ""); }} />
                      {customerMode === "new" && <Card>
                        <Text style={s.label}>Pelanggan baru</Text>
                        <Field label="Nama pelanggan" value={name} onChangeText={setName} />
                        <Field label="Nomor WhatsApp / telepon" value={phone} onChangeText={setPhone} />
                        <Text style={s.muted}>Pelanggan disimpan bersama pesanan saat transaksi dikonfirmasi.</Text>
                      </Card>}
                      </>}
                      <Button
                        primary
                        title="Lanjut pilih layanan"
                        disabled={busy || !catalog || (orderType === "PARTNER" ? !partner : customerMode === "existing" ? !customer : name.trim().length < 2 || name.trim().length > 120 || (!!phone.trim() && !/^[\d+()\-\s]{6,24}$/.test(phone.trim())))}
                        onPress={() => setStep(2)}
                      />
                    </>
                  ) : step === 2 ? (
                    <>
                      <Text style={s.muted}>
                        Pilih layanan yang dibutuhkan pelanggan.
                      </Text>
                      {!!intake && <Text style={s.muted}>Intake {intake.intakeBatchNo} · Cocokkan layanan dan periksa jumlah/berat.</Text>}
                      <RecordPicker endpoint="/api/services" label="Layanan" value={selected} onSelect={setSelected} extra="&status=active" disabled={busy}/>
                      {selected&&<Text style={s.body}>{money(catalog?.prices[selected.id]??selected.price)} / {selected.unit}</Text>}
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
                                unitPrice: catalog?.prices[selected.id]??selected.price,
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
                          {intake&&<RecordPicker endpoint="/api/services" label={`Layanan item ${i+1}`} value={l.serviceId?{id:l.serviceId,name:l.serviceName}:null} extra="&status=active" disabled={busy} onSelect={service=>setLines(lines.map((line,j)=>j===i?{...line,serviceId:service.id,serviceName:service.name,serviceUnit:service.unit,unitPrice:catalog?.prices[service.id]??service.price}:line))}/>}
                          <Field label={`Jumlah item ${i+1} (${l.serviceUnit})`} value={String(l.quantity)} numeric onChangeText={value=>setLines(lines.map((line,j)=>j===i?{...line,quantity:Number(value.replace(",","."))}:line))}/>
                          {intake&&<Field label={`Berat item ${i+1} (kg)`} value={l.weightKg==null?"":String(l.weightKg)} numeric onChangeText={value=>setLines(lines.map((line,j)=>j===i?{...line,weightKg:value.trim()?Number(value.replace(",",".")):null}:line))}/>}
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
                        disabled={!lines.length || lines.some(l=>!l.serviceId||!Number.isFinite(l.quantity)||l.quantity<=0||l.quantity>1000000||(l.weightKg!=null&&(!Number.isFinite(l.weightKg)||l.weightKg<0||l.weightKg>1000000)))}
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
                        <Text style={s.title}>{orderType === "PARTNER" ? partner?.name : name}</Text>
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
                        {preview.pickupFee>0&&<Text style={s.body}>Jemput {money(preview.pickupFee)}</Text>}
                        {preview.deliveryFee>0&&<Text style={s.body}>Antar {money(preview.deliveryFee)}</Text>}
                        {preview.taxAmount>0&&<Text style={s.body}>Pajak {preview.taxRate}% · {money(preview.taxAmount)}</Text>}
                        <Text style={s.muted}>
                          Jumlah akhir ditentukan server saat disimpan.
                        </Text>
                      </Card>
                      {can(user.role, "payments.create") && (
                        <>
                          <NotificationToggle label="Bayar lunas · isi seluruh total pesanan" value={payFull || (Number(paid)===preview.total && preview.total>0)} onChange={checked=>{setPayFull(checked);setPaid(checked?String(preview.total):"0");}} disabled={busy}/>
                          <Field
                            label="Bayar sekarang (Rp), isi 0 bila belum bayar"
                            value={payFull?String(preview.total):paid}
                            onChangeText={value=>{setPayFull(false);setPaid(value);}}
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
                          {enteredPayment > 0 && <NotificationToggle value={notifyAdvance} onChange={setNotifyAdvance} disabled={busy} label="Kirim WhatsApp konfirmasi uang muka" />}
                        </>
                      )}
                      <NotificationToggle value={notifyOrder} onChange={setNotifyOrder} disabled={busy} label="Kirim WhatsApp pesanan baru" />
                      <Button
                        primary
                        title="Simpan pesanan"
                        disabled={
                          busy ||
                          !!discount.error ||
                          !catalog || !Number.isInteger(enteredPayment) ||
                          enteredPayment < 0 ||
                          enteredPayment > preview.total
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
            ) : menu === "/api/partner-ops" ? (
              <PartnerOperations user={user} onOpenOrder={id=>void openOrder(id)} onCreateOrder={fromIntake}/>
            ) : menu === "/api/partner-invoices" ? (
              <PartnerInvoicesScreen user={user} onOpenOrder={id=>void openOrder(id)}/>
            ) : managed ? (
              <ManagementScreen resource={menu} user={user}/>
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
                    <View key={row.id} style={{paddingVertical:10,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:c.border,gap:4}}>
                      <Text style={s.label}>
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
                          row.order?.customer?.name ||
                          row.phone ||
                          ""}
                      </Text>
                      {row.amount!==undefined&&<Text style={s.body}>{row.type === "REFUND" ? "Refund · " : ""}{money(row.amount)} · {PAYMENT_METHODS.find(m=>m.value===row.method)?.label||row.method||""}</Text>}
                      {(row.paidAt||row.createdAt)&&<Text style={s.muted}>{formatDateTime(row.paidAt||row.createdAt)}</Text>}
                      {row.actorName&&<Text style={s.muted}>{row.actorName} · {row.entity}</Text>}
                      {menu==="/api/payments"&&row.order?.id&&<Button title={`Buka ${row.order.orderNo}`} onPress={()=>void openOrder(row.order.id)}/>}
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
                        <Button title="Print invoice" disabled={busy} onPress={()=>void act(async()=>{await printInvoicePdf(row.id,row.invoiceNo);})}/>
                        <Button title="Lihat pesanan invoice" disabled={busy || !row.order?.id} onPress={() => void openOrder(row.order.id)} />
                      </>}
                      {row.orderNo && (
                        <Button
                          title="Lihat detail"
                          onPress={() => void openOrder(row.id)}
                        />
                      )}
                    </View>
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
                <Text style={s.muted}>BunaLaundry App · Versi 2.2</Text>
                <Text style={s.muted}>
                  Semua kebutuhan laundry, dalam satu tempat.
                </Text>
                {[
                  ["customers", "Pelanggan", "customers.view"],
                  ["services", "Layanan dan harga", "services.view"],
                  ["treatments", "Treatment tambahan", "services.view"],
                  ["partners", "Mitra", "partners.view"],
                  ["partner-ops", "Intake & operasional mitra", "partner.ops"],
                  ["partner-invoices", "Invoice mitra", "partner.invoice"],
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
                      artIndex={menuArtIndex[path] ?? (path === "partner-invoices" ? 3 : path === "treatments" ? 0 : 2)}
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
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.8,
    color: c.text,
    marginBottom: 8,
  },
  label: { fontSize: 14, fontWeight: "600", color: c.text, marginBottom: 6 },
  body: { fontSize: 14, color: c.text, lineHeight: 23, marginBottom: 4 },
  muted: { fontSize: 13, color: c.muted, lineHeight: 21 },
  content: { paddingHorizontal: 18, paddingTop: 6, gap: 12, paddingBottom: 24 },
  card: {
    padding: 12,
    backgroundColor: c.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.border,
    gap: 10,
  },
  input: {
    minHeight: 48,
    fontSize: 14,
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
    fontSize: 14,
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
