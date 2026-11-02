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
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}) => (
  <Pressable
    accessibilityRole="button"
    disabled={disabled}
    onPress={onPress}
    style={[s.button, disabled && { opacity: 0.45 }]}
  >
    <Text style={s.buttonText}>{title}</Text>
  </Pressable>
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
          <Text style={s.brand}>BUNA Laundry</Text>
          <Text style={s.muted}>
            {user
              ? `${user.name} • ${user.role}`
              : "Operasional laundry, lebih mudah"}
          </Text>
        </View>
        <ScrollView
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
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
            <Card>
              <Text style={s.title}>Selamat datang</Text>
              <Field label="Email" value={email} onChangeText={setEmail} />
              <Field
                label="Kata sandi"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />
              <Button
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
            </Card>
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
                          setDetail(await request("/api/orders/" + detail.id));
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
                    <Button
                      key={m.value}
                      title={(method === m.value ? "✓ " : "") + m.label}
                      onPress={() => setMethod(m.value)}
                    />
                  ))}
                  <Button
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
            <>
              <Text style={s.title}>Selamat bekerja, {user.name}</Text>
              <Text style={s.muted}>
                {new Date().toLocaleDateString("id-ID", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </Text>
              {can(user.role, "orders.create") && (
                <Button
                  title="＋ Transaksi Baru"
                  onPress={() => nav("Kasir")}
                />
              )}
              <Card>
                <Text style={s.title}>Ringkasan operasional</Text>
                {summary ? (
                  <>
                    <Text style={s.body}>Masuk hari ini: {summary.today}</Text>
                    <Text style={s.body}>Pesanan aktif: {summary.active}</Text>
                    <Text style={s.body}>Siap diambil: {summary.ready}</Text>
                  </>
                ) : (
                  <Text style={s.body}>Ringkasan belum tersedia</Text>
                )}
              </Card>
              <Button title="Cari Pesanan" onPress={() => nav("Pesanan")} />
              <Button title="Segarkan data" onPress={() => void act(load)} />
            </>
          ) : tab === "Kasir" ? (
            can(user.role, "orders.create") ? (
              <>
                <Text style={s.title}>Transaksi baru</Text>
                <Text style={s.label}>
                  Langkah {step} dari 3 ·{" "}
                  {["Pelanggan", "Layanan", "Pembayaran"][step - 1]}
                </Text>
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
                      <Button
                        key={row.id}
                        title={`${customer?.id === row.id ? "✓ " : ""}${row.name} · ${row.phone || "Tanpa telepon"}`}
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
                      title="Lanjut pilih layanan"
                      disabled={name.trim().length < 2}
                      onPress={() => setStep(2)}
                    />
                  </>
                ) : step === 2 ? (
                  <>
                    {services.map((service) => (
                      <Button
                        key={service.id}
                        title={`${selected?.id === service.id ? "✓ " : ""}${service.name} · ${money(service.price)}/${service.unit}`}
                        onPress={() => setSelected(service)}
                      />
                    ))}
                    <Field
                      label={`Jumlah / berat ${selected?.unit || ""}`}
                      value={qty}
                      onChangeText={setQty}
                      numeric
                    />
                    <Button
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
                          <Button
                            key={m.value}
                            title={(method === m.value ? "✓ " : "") + m.label}
                            onPress={() => setMethod(m.value)}
                          />
                        ))}
                      </>
                    )}
                    <Text style={s.muted}>
                      Notifikasi WhatsApp tidak dikirim dari versi pengujian
                      ini.
                    </Text>
                    <Button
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
                {tab === "Pesanan" ? "Pesanan" : menu.replace("/api/", "")}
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
                    <Button
                      key={v}
                      title={(filter === v ? "✓ " : "") + l}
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
                  <Text style={s.body}>Belum ada data untuk ditampilkan.</Text>
                </Card>
              )}
              {rows.map((row) => (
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
                    {row.customer?.name || row.partner?.name || row.phone || ""}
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
                      {(ORDER_STATUS_LABELS as any)[row.status] || row.status}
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
              ))}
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
              <Text style={s.title}>Menu</Text>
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
                  <Button
                    key={path}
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
        </ScrollView>
        {user && (
          <View style={s.tabs}>
            {[
              ["Beranda", "⌂"],
              ["Kasir", "＋"],
              ["Pesanan", "≡"],
              ["Menu", "⋯"],
            ].map(([t, icon]) => (
              <Pressable
                key={t}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === t }}
                style={[s.tab, tab === t && { backgroundColor: c.light }]}
                onPress={() => nav(t)}
              >
                <Text style={{ color: c.primary, fontSize: 22 }}>{icon}</Text>
                <Text style={{ color: c.text, fontSize: 16 }}>{t}</Text>
              </Pressable>
            ))}
          </View>
        )}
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
    padding: 20,
    backgroundColor: c.surface,
    borderBottomWidth: 1,
    borderColor: c.light,
  },
  brand: { fontSize: 24, fontWeight: "800", color: c.primary },
  title: { fontSize: 22, fontWeight: "700", color: c.text, marginBottom: 12 },
  label: { fontSize: 18, fontWeight: "600", color: c.text, marginBottom: 8 },
  body: { fontSize: 16, color: c.text, lineHeight: 26, marginBottom: 6 },
  muted: { fontSize: 16, color: c.muted, lineHeight: 24 },
  content: { padding: 20, gap: 16, paddingBottom: 36 },
  card: {
    padding: 20,
    backgroundColor: c.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.light,
    gap: 8,
  },
  input: {
    minHeight: 56,
    fontSize: 18,
    color: c.text,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.muted,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
  },
  button: {
    minHeight: 56,
    backgroundColor: c.primary,
    borderRadius: 12,
    padding: 16,
    justifyContent: "center",
    alignItems: "center",
    marginVertical: 4,
    marginRight: 4,
  },
  buttonText: {
    fontSize: 18,
    fontWeight: "600",
    color: "white",
    textAlign: "center",
  },
  tabs: {
    flexDirection: "row",
    backgroundColor: c.surface,
    borderTopWidth: 1,
    borderColor: c.light,
  },
  tab: {
    flex: 1,
    minHeight: 68,
    alignItems: "center",
    justifyContent: "center",
    padding: 6,
  },
});
