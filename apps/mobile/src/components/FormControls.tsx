import React, { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors as c } from "../theme";

export function NotificationToggle({ value, onChange, disabled = false, label = "Kirim notifikasi WhatsApp" }: {
  value: boolean; onChange: (value: boolean) => void; disabled?: boolean; label?: string;
}) {
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: value, disabled }}
    aria-checked={value}
    accessibilityLabel={label} disabled={disabled} onPress={() => onChange(!value)} style={s.checkRow}>
    <View style={[s.box, value && { backgroundColor: c.primary, borderColor: c.primary }]}>
      <Text style={{ color: "white", fontWeight: "700" }}>{value ? "✓" : ""}</Text>
    </View>
    <Text style={s.checkLabel}>{label}</Text>
  </Pressable>;
}

export function Dropdown({ label, value, options, onChange, disabled = false, placeholder = "Pilih…" }: {
  label: string; value: string; options: { value: string; label: string }[];
  onChange: (value: string) => void; disabled?: boolean; placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  return <View style={{ gap: 6 }}>
    <Text style={s.label}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ expanded: open, disabled }} disabled={disabled}
      onPress={() => setOpen(true)} style={[s.select, disabled && { opacity: 0.5 }]}>
      <Text style={[s.value, { flex: 1 }]}>{options.find(o => o.value === value)?.label || placeholder}</Text>
      <Text style={s.value}>⌄</Text>
    </Pressable>
    <Modal visible={open} transparent animationType="none" onRequestClose={() => setOpen(false)}>
      <View style={s.scrim}>
        <View accessibilityViewIsModal style={s.sheet}>
          <Text accessibilityRole="header" style={s.heading}>{label}</Text>
          <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
            {options.map(option => <Pressable key={option.value} accessibilityRole="radio"
              aria-checked={value === option.value}
              accessibilityState={{ checked: value === option.value }} onPress={() => { onChange(option.value); setOpen(false); }} style={s.option}>
              <Text style={[s.value, { flex: 1 }]}>{option.label}</Text>
              <Text style={{ color: c.primary }}>{value === option.value ? "●" : "○"}</Text>
            </Pressable>)}
          </ScrollView>
          <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={s.option}>
            <Text style={{ color: c.primary, fontWeight: "600" }}>Tutup</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  label: { fontSize: 14, color: c.text, fontWeight: "600" },
  checkRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  checkLabel: { flex: 1, color: c.text, fontSize: 14, lineHeight: 20 },
  box: { width: 22, height: 22, borderWidth: 1.5, borderColor: c.muted, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  select: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: c.border, borderRadius: 12, flexDirection: "row", alignItems: "center", backgroundColor: "#F7F9FB", gap: 10 },
  value: { color: c.text, fontSize: 15, lineHeight: 22 },
  scrim: { flex: 1, backgroundColor: "#111D3466", justifyContent: "center", padding: 22 },
  sheet: { backgroundColor: "white", borderRadius: 18, padding: 16, maxHeight: "85%" },
  heading: { fontSize: 19, color: c.text, fontWeight: "700", marginBottom: 12 },
  option: { minHeight: 48, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.border },
});
