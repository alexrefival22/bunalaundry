import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";
import { request } from "../api";
import { colors as c } from "../theme";
import { Touch } from "./Touch";
import type { CustomerOption } from "./CustomerPicker";

/** Creation uses the same fields and limits as the web customer form. */
export function CustomerForm({
  onSaved,
  onCancel,
  initialName = "",
  initialPhone = "",
}: {
  onSaved: (customer: CustomerOption) => void;
  onCancel: () => void;
  initialName?: string;
  initialPhone?: string;
}) {
  const [values, setValues] = useState({ name: initialName, phone: initialPhone, email: "", address: "", notes: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const guard = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function save() {
    if (guard.current || uncertain) return;
    const payload = {
      name: values.name.trim(),
      phone: values.phone.trim(),
      email: values.email.trim(),
      address: values.address.trim(),
      notes: values.notes.trim(),
      active: true,
    };
    if (payload.name.length < 2) { setError("Nama pelanggan minimal 2 karakter."); return; }
    if (payload.phone && !/^[\d+()\-\s]{6,24}$/.test(payload.phone)) { setError("Nomor telepon tidak valid."); return; }
    if (payload.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) { setError("Alamat email tidak valid."); return; }
    guard.current = true;
    setSaving(true);
    setError("");
    try {
      const customer = await request<CustomerOption>("/api/customers", "POST", payload);
      if (mounted.current) onSaved(customer);
    } catch (reason) {
      if (!mounted.current) return;
      const message = reason instanceof Error ? reason.message : "Pelanggan belum dapat disimpan.";
      const ambiguous = message.includes("Hasil belum dapat dipastikan");
      setUncertain(ambiguous);
      setError(ambiguous ? "Hasil penyimpanan belum pasti. Kembali dan periksa daftar pelanggan sebelum menambah ulang." : message);
    } finally {
      guard.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  return (
    <View style={s.form}>
      <Text style={s.title}>Tambah pelanggan</Text>
      <Text style={s.hint}>Pelanggan baru langsung aktif dan dapat dipilih di Kasir.</Text>
      {([
        ["name", "Nama pelanggan *", 120],
        ["phone", "Nomor WhatsApp / telepon", 24],
        ["email", "Email (opsional)", 160],
        ["address", "Alamat (opsional)", 400],
        ["notes", "Catatan internal (opsional)", 500],
      ] as const).map(([key, label, maxLength]) => (
        <View key={key} style={{ gap: 5 }}>
          <Text style={s.label}>{label}</Text>
          <TextInput
            accessibilityLabel={label}
            value={values[key]}
            editable={!saving && !uncertain}
            maxLength={maxLength}
            keyboardType={key === "phone" ? "phone-pad" : key === "email" ? "email-address" : "default"}
            autoCapitalize={key === "email" ? "none" : "sentences"}
            autoCorrect={key !== "email" && key !== "phone"}
            multiline={key === "address" || key === "notes"}
            onChangeText={(text) => {
              setValues((current) => ({ ...current, [key]: text }));
              setError("");
            }}
            style={[s.input, (key === "address" || key === "notes") && s.multiline]}
          />
        </View>
      ))}
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      <View style={s.actions}>
        <Touch accessibilityRole="button" disabled={saving} onPress={onCancel} style={s.button}>
          <Text style={s.secondary}>{uncertain ? "Kembali ke daftar" : "Batal"}</Text>
        </Touch>
        <Touch accessibilityRole="button" disabled={saving || uncertain || values.name.trim().length < 2} onPress={() => void save()} style={[s.button, s.primary, (saving || uncertain || values.name.trim().length < 2) && { opacity: 0.4 }]}>
          {saving ? <ActivityIndicator color="white" accessibilityLabel="Menyimpan pelanggan" /> : <Text style={s.primaryText}>Tambah pelanggan</Text>}
        </Touch>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  form: { padding: 14, borderRadius: 14, borderWidth: 1, borderColor: c.border, gap: 12 },
  title: { color: c.text, fontSize: 20, fontWeight: "700" },
  hint: { fontSize: 13, lineHeight: 19, color: c.muted },
  label: { fontSize: 14, fontWeight: "600", color: c.text },
  input: { minHeight: 48, padding: 12, borderRadius: 10, fontSize: 15, color: c.text, backgroundColor: "#F7F9FB", borderWidth: 1, borderColor: c.border },
  multiline: { minHeight: 72, textAlignVertical: "top" },
  error: { color: c.error, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  button: { minHeight: 48, flexGrow: 1, paddingHorizontal: 12, paddingVertical: 10, justifyContent: "center", alignItems: "center", borderRadius: 10, borderWidth: 1, borderColor: c.border },
  primary: { backgroundColor: c.primary, borderColor: c.primary },
  secondary: { color: c.primary, fontSize: 14, fontWeight: "600" },
  primaryText: { color: "white", fontSize: 14, fontWeight: "600" },
});
