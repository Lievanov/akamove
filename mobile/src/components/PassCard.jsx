import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { formatDateTime, formatDay } from "../lib/format";
import Button from "./Button";
import { STATUS_LABELS, statusKey } from "../lib/passes";
import { colors, radius, space } from "../lib/theme";

const STATUS_COLORS = {
  in_use: { color: colors.success, backgroundColor: colors.successSoft },
  queued: { color: colors.dark, backgroundColor: colors.cream },
  expired: { color: colors.danger, backgroundColor: colors.dangerSoft },
  used_up: { color: colors.muted, backgroundColor: colors.cream },
};

// One punch pass: balance, status and dates. With `showHistory`, its
// punches can be expanded (open by default for the pass in use).
export default function PassCard({ pass, showStudio = false, showHistory = false }) {
  const key = statusKey(pass);
  const [open, setOpen] = useState(key === "in_use");
  const usable = pass.status === "active";
  const fraction = pass.total_entries ? pass.remaining / pass.total_entries : 0;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          {showStudio ? <Text style={styles.studio}>{pass.studio_name}</Text> : null}
          <Text style={styles.name}>{pass.name}</Text>
        </View>
        <Text style={[styles.status, STATUS_COLORS[key]]}>{STATUS_LABELS[key]}</Text>
      </View>

      <View
        accessible
        accessibilityLabel={`${pass.remaining} of ${pass.total_entries} classes left`}
        style={styles.balanceRow}
      >
        <Text style={[styles.remaining, !usable && { color: colors.muted }]}>{pass.remaining}</Text>
        <Text style={styles.balanceText}>
          of {pass.total_entries} {pass.total_entries === 1 ? "class" : "classes"} left
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${fraction * 100}%` }, !usable && { backgroundColor: colors.border }]} />
      </View>

      <Text style={styles.meta}>
        Bought {formatDay(pass.purchased_on)}
        {pass.expires_on
          ? ` · ${pass.status === "expired" ? "Expired" : "Expires"} ${formatDay(pass.expires_on)}`
          : " · No expiry"}
      </Text>

      {pass.in_use ? (
        <Button
          title="Check in"
          onPress={() =>
            router.push({ pathname: "/check-in", params: { studio: pass.studio_id, studioName: pass.studio_name } })
          }
        />
      ) : null}

      {showHistory && pass.entries.length > 0 ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen((value) => !value)}
            style={styles.toggle}
          >
            <Text style={styles.toggleText}>
              {open ? "Hide" : "Show"} {pass.entries.length} {pass.entries.length === 1 ? "class" : "classes"} used
            </Text>
          </Pressable>
          {open
            ? pass.entries.map((entry) => (
                <View key={entry.id} style={styles.entry}>
                  <Text style={styles.entryDate}>{formatDateTime(entry.used_at)}</Text>
                  <Text style={styles.meta}>
                    {[entry.class_name, entry.location_name].filter(Boolean).join(" · ") || "Class"}
                  </Text>
                </View>
              ))
            : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  header: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  studio: { fontSize: 13, fontWeight: "600", color: colors.muted },
  name: { fontSize: 17, fontWeight: "700", color: colors.dark },
  status: {
    fontSize: 13,
    fontWeight: "700",
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: "hidden",
  },
  balanceRow: { flexDirection: "row", alignItems: "baseline", gap: space.sm },
  remaining: { fontSize: 36, fontWeight: "800", color: colors.pinkDeep },
  balanceText: { fontSize: 15, color: colors.muted },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.cream, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4, backgroundColor: colors.pinkDeep },
  meta: { fontSize: 14, color: colors.muted },
  toggle: { minHeight: 40, justifyContent: "center" },
  toggleText: { fontSize: 15, fontWeight: "600", color: colors.pinkDeep },
  entry: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: space.sm, gap: 2 },
  entryDate: { fontSize: 15, fontWeight: "600", color: colors.dark },
});
