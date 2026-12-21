import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius, space } from "../lib/theme";

// variant: "primary" (filled pink), "secondary" (outlined), "link" (text only).
export default function Button({ title, onPress, variant = "primary", loading = false, disabled = false, icon }) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        pressed && variant === "primary" && { backgroundColor: colors.vermilionDeeper },
        pressed && variant !== "primary" && { opacity: 0.7 },
        isDisabled && { opacity: 0.6 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === "primary" ? colors.white : colors.vermilionDeep} />
      ) : (
        <View style={styles.content}>
          {icon}
          <Text style={[styles.label, styles[`${variant}Label`]]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    alignItems: "center",
    justifyContent: "center",
  },
  content: { flexDirection: "row", alignItems: "center", gap: space.sm },
  primary: { backgroundColor: colors.vermilionDeep },
  secondary: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  link: { minHeight: 40, paddingHorizontal: space.xs },
  label: { fontSize: 16, fontWeight: "600" },
  primaryLabel: { color: colors.white },
  secondaryLabel: { color: colors.dark },
  linkLabel: { color: colors.vermilionDeep, fontSize: 15 },
});
