import { Touch, SoftScene } from "./src/components/Touch";
import { menuArtIndex } from "./src/components/Artwork";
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
      ? "/api/customers"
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
      setPages(data.pageCount || 1);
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
  const preview = computeOrderTotals({ items: lines });
  async function openOrder(id: string) {
    await act(async () => {
      setDetail(await request("/api/orders/" + id));
      setPaid("0");
    });
  }
  function nav(t: string) {
    setTab(t);
    setMenu("");
    setDetail(null);
    setQ("");
    setPage(1);
    setFilter("");
    if (t === "Kasir" && can(user?.role, "orders.create"))
      void act(async () => {
        const data = await request("/api/services?status=active&pageSize=100");
        setServices(data.rows);
      });
  }
  async function save() {
    await act(async () => {
      const result = await writeOnce("/api/orders", {
        type: "RETAIL",
        customerId: customer?.id,
        customerName: customer ? null : name,
        customerPhone: phone || null,
        items: lines,
        notes,
        sendNotification: false,
        ...(Number(paid) > 0
          ? { advancePayment: { amount: Number(paid), method } }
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
      setTab("Pesanan");
      Alert.alert("Berhasil", "Pesanan berhasil disimpan");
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
                  <Text style={s.body}>
                    Dibayar {money(detail.paidAmount)} · Sisa{" "}
                    {money(detail.dueAmount)}
                  </Text>
                  <Text style={s.body}>{detail.notes}</Text>
                </Card>
                {!detail.invoice && can(user.role, "invoices.view") && (
                  <Button
                    title="Terbitkan invoice"
                    disabled={busy}
                    onPress={() =>
                      confirm(
                        "Terbitkan invoice untuk pesanan ini?",
                        () =>
                          void act(async () => {
                            await request(
                              `/api/orders/${detail.id}/invoice`,
                              "POST",
                              { sendNotification: false },
                            );
                            setDetail(
                              await request("/api/orders/" + detail.id),
                            );
                          }),
                      )
                    }
                  />
                )}
                {detail.invoice && (
                  <Card>
                    <Text style={s.title}>
                      Invoice {detail.invoice.invoiceNo}
                    </Text>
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
                                { amount: Number(paid), method },
                              );
                              setDetail(result.order);
                              setPaid("0");
                              Alert.alert(
                                "Berhasil",
                                "Pembayaran berhasil dicatat",
                              );
                            }),
                        )
                      }
                    />
                  </Card>
                )}
                {can(user.role, "orders.status") && (
                  <Card>
                    <Text style={s.title}>Ubah status</Text>
                    {ORDER_STATUSES.filter(
                      (st) =>
                        st !== "CANCELLED" &&
                        canTransition(detail.status, st, user.role),
                    ).map((st) => (
                      <Button
                        key={st}
                        title={ORDER_STATUS_LABELS[st]}
                        disabled={busy}
                        onPress={() =>
                          confirm(
                            `Ubah menjadi ${ORDER_STATUS_LABELS[st]}?`,
                            () =>
                              void act(async () => {
                                await request(
                                  `/api/orders/${detail.id}/status`,
                                  "PATCH",
                                  { status: st, notify: false },
                                );
                                setDetail(
                                  await request("/api/orders/" + detail.id),
                                );
                              }),
                          )
                        }
                      />
                    ))}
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
                      <Field
                        label="Cari pelanggan"
                        value={q}
                        onChangeText={setQ}
                      />
                      {rows.map((row) => (
                        <ChoiceRow
                          key={row.id}
                          title={row.name}
                          subtitle={row.phone || "Tanpa telepon"}
                          selected={customer?.id === row.id}
                          icon="users"
                          onPress={() => {
                            setCustomer(row);
                            setName(row.name);
                            setPhone(row.phone || "");
                          }}
                        />
                      ))}
                      <Button
                        title="Pelanggan baru"
                        onPress={() => {
                          setCustomer(null);
                          setName("");
                          setPhone("");
                        }}
                      />
                      <Field
                        label="Nama pelanggan"
                        value={name}
                        onChangeText={setName}
                      />
                      <Field
                        label="Nomor telepon"
                        value={phone}
                        onChangeText={setPhone}
                      />
                      <Button
                        primary
                        title="Lanjut pilih layanan"
                        disabled={name.trim().length < 2}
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
                        <Text style={s.title}>{name}</Text>
                        {lines.map((l, i) => (
                          <Text key={i} style={s.body}>
                            {l.serviceName} · {l.quantity} {l.serviceUnit}
                          </Text>
                        ))}
                        <Text style={s.title}>
                          Estimasi {money(preview.total)}
                        </Text>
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
                        </>
                      )}
                      <Text style={s.muted}>
                        Notifikasi WhatsApp tidak dikirim dari versi pengujian
                        ini.
                      </Text>
                      <Button
                        primary
                        title="Simpan pesanan"
                        disabled={
                          busy ||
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
                          row.phone ||
                          ""}
                      </Text>
                      {row.total !== undefined && (
                        <Text style={s.body}>{money(row.total)}</Text>
                      )}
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
    </SafeAreaProvider>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  header: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 14,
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
    fontSize: 26,
    fontWeight: "700",
    letterSpacing: -0.8,
    color: c.text,
    marginBottom: 8,
  },
  label: { fontSize: 16, fontWeight: "600", color: c.text, marginBottom: 9 },
  body: { fontSize: 16, color: c.text, lineHeight: 26, marginBottom: 6 },
  muted: { fontSize: 16, color: c.muted, lineHeight: 24 },
  content: { paddingHorizontal: 22, paddingTop: 8, gap: 14, paddingBottom: 30 },
  card: {
    padding: 20,
    backgroundColor: c.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: c.border,
    gap: 10,
  },
  input: {
    minHeight: 58,
    fontSize: 18,
    color: c.text,
    backgroundColor: "#F7F9FB",
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  button: {
    minHeight: 56,
    backgroundColor: "white",
    borderRadius: 15,
    padding: 16,
    borderWidth: 1,
    borderColor: c.border,
    justifyContent: "center",
    alignItems: "center",
    marginVertical: 3,
  },
  primaryButton: { backgroundColor: c.primary, borderColor: c.primary },
  buttonText: {
    fontSize: 17,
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
