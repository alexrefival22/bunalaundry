import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";
import { request } from "../api";
import { colors as c } from "../theme";
import { Touch } from "./Touch";

export type CustomerOption = {
  id: string;
  name: string;
  code?: string;
  phone?: string | null;
};
export type CustomerMode = "existing" | "new";
const PAGE_SIZE = 5;

/** Server-paginated options: customer count never determines the form height. */
export function CustomerPicker({
  value,
  mode,
  onModeChange,
  onSelect,
  disabled = false,
}: {
  value: CustomerOption | null;
  mode: CustomerMode;
  onModeChange: (mode: CustomerMode) => void;
  onSelect: (customer: CustomerOption) => void;
  disabled?: boolean;
}) {
  const [expanded, setExpanded] = useState(!value);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [rows, setRows] = useState<CustomerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");
  const generation = useRef(0);
  const showResults = mode === "existing" && (!value || expanded);
  const resultsKey = JSON.stringify([page, query.trim(), reload]);
  // Hide previous-page/search options immediately, including the debounce gap.
  const pending = loading || loadedKey !== resultsKey;

  useEffect(() => {
    const current = ++generation.current;
    if (!showResults) return;
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      setRows([]);
      void request<{ rows: CustomerOption[]; pageCount: number }>(
        `/api/customers?status=active&pageSize=${PAGE_SIZE}&page=${page}&q=${encodeURIComponent(query.trim())}`,
      )
        .then((result) => {
          if (!active || current !== generation.current) return;
          setRows(result.rows.slice(0, PAGE_SIZE));
          setPages(Math.max(1, result.pageCount));
        })
        .catch((reason: unknown) => {
          if (active && current === generation.current)
            setError(reason instanceof Error ? reason.message : "Daftar pelanggan belum dapat dimuat.");
        })
        .finally(() => {
          if (active && current === generation.current) {
            setLoadedKey(resultsKey);
            setLoading(false);
          }
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      active = false;
    };
  }, [showResults, page, query, reload, resultsKey]);

  return (
    <View style={s.container}>
      <View style={s.modes}>
        {([
          ["existing", "Pelanggan terdaftar"],
          ["new", "Pelanggan baru"],
        ] as const).map(([item, label]) => (
          <Touch
            key={item}
            accessibilityRole="radio"
            aria-checked={mode === item}
            accessibilityState={{ checked: mode === item, disabled }}
            disabled={disabled}
            onPress={() => onModeChange(item)}
            style={[s.mode, mode === item && s.selected]}
          >
            <Text style={[s.modeText, mode === item && s.selectedText]}>{label}</Text>
          </Touch>
        ))}
      </View>
      {mode === "existing" && value && (
        <View style={s.chosen}>
          <View style={{ flex: 1 }}>
            <Text style={s.name}>{value.name}</Text>
            <Text style={s.hint}>{[value.code, value.phone].filter(Boolean).join(" · ")}</Text>
          </View>
          <Touch
            accessibilityRole="button"
            disabled={disabled}
            onPress={() => setExpanded(!expanded)}
            style={s.smallButton}
          >
            <Text style={s.link}>{expanded ? "Tutup" : "Ganti"}</Text>
          </Touch>
        </View>
      )}
      {showResults && (
        <View style={s.results}>
          <TextInput
            accessibilityLabel="Cari pelanggan berdasarkan nama, kode, atau telepon"
            placeholder="Cari nama / kode / telepon"
            placeholderTextColor={c.muted}
            value={query}
            editable={!disabled}
            onChangeText={(text) => {
              generation.current++;
              setRows([]);
              setLoading(true);
              setQuery(text);
              setPage(1);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={120}
            style={s.input}
          />
          {pending ? <ActivityIndicator accessibilityLabel="Memuat pelanggan" color={c.primary} /> : null}
          {!pending && !!error && (
            <View>
              <Text accessibilityRole="alert" style={s.error}>{error}</Text>
              <Touch accessibilityRole="button" style={s.smallButton} onPress={() => setReload(reload + 1)}>
                <Text style={s.link}>Coba lagi</Text>
              </Touch>
            </View>
          )}
          {!pending && !error && rows.length === 0 && (
            <Text style={s.hint}>Pelanggan tidak ditemukan. Pilih Pelanggan baru untuk melanjutkan.</Text>
          )}
          {(pending ? [] : rows).map((customer) => (
            <Touch
              key={customer.id}
              accessibilityRole="radio"
              accessibilityLabel={`${customer.name}${customer.phone ? `, ${customer.phone}` : ""}`}
              accessibilityState={{ checked: value?.id === customer.id, disabled }}
              disabled={disabled}
              style={s.result}
              onPress={() => {
                onSelect(customer);
                setExpanded(false);
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{customer.name}</Text>
                <Text style={s.hint}>{[customer.code, customer.phone].filter(Boolean).join(" · ")}</Text>
              </View>
              <Text style={s.link}>{value?.id === customer.id ? "✓" : "Pilih"}</Text>
            </Touch>
          ))}
          {(!error || pending) && (
            <View style={s.pagination}>
              <Touch accessibilityRole="button" accessibilityLabel="Halaman pelanggan sebelumnya" disabled={disabled || pending || page <= 1} onPress={() => setPage(page - 1)} style={s.smallButton}>
                <Text style={[s.link, (pending || page <= 1) && s.disabled]}>‹</Text>
              </Touch>
              <Text style={s.hint}>{page} / {pages} · maks. {PAGE_SIZE} pelanggan</Text>
              <Touch accessibilityRole="button" accessibilityLabel="Halaman pelanggan berikutnya" disabled={disabled || pending || page >= pages} onPress={() => setPage(page + 1)} style={s.smallButton}>
                <Text style={[s.link, (pending || page >= pages) && s.disabled]}>›</Text>
              </Touch>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { gap: 10 },
  modes: { flexDirection: "row", gap: 8 },
  mode: { flex: 1, minHeight: 48, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" },
  selected: { backgroundColor: c.light, borderColor: c.primary },
  modeText: { color: c.muted, fontSize: 14, fontWeight: "600", textAlign: "center" },
  selectedText: { color: c.primary },
  chosen: { flexDirection: "row", gap: 8, alignItems: "center", padding: 12, backgroundColor: c.light, borderRadius: 12 },
  name: { fontSize: 15, fontWeight: "600", color: c.text },
  hint: { fontSize: 13, color: c.muted, lineHeight: 19 },
  results: { borderWidth: 1, borderColor: c.border, borderRadius: 12, padding: 10, gap: 8 },
  input: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, color: c.text, fontSize: 15, backgroundColor: "#F7F9FB" },
  result: { minHeight: 56, paddingVertical: 8, paddingHorizontal: 2, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderColor: c.border },
  smallButton: { minHeight: 48, minWidth: 48, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
  link: { fontSize: 15, fontWeight: "600", color: c.primary },
  pagination: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 2 },
  disabled: { color: "#A2AFBC" },
  error: { fontSize: 14, lineHeight: 20, color: c.error },
});
