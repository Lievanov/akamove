import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radius, space } from "../lib/theme";

export default function TextField({ label, error, ...inputProps }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, focused && styles.focused, error && styles.invalid]}
        {...inputProps}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs },
  label: { fontSize: 14, fontWeight: "600", color: colors.dark },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    fontSize: 16,
    color: colors.dark,
    backgroundColor: colors.white,
  },
  focused: { borderColor: colors.vermilionDeep },
  invalid: { borderColor: colors.danger },
  error: { fontSize: 13, color: colors.danger },
});
