import { StyleSheet, Text, View } from "react-native";
import { colors, radius, space } from "../lib/theme";

// Inline feedback. tone: "danger" | "success".
export default function Notice({ tone = "danger", children }) {
  const danger = tone === "danger";
  return (
    <View
      accessibilityRole="alert"
      style={[styles.box, { backgroundColor: danger ? colors.dangerSoft : colors.successSoft }]}
    >
      <Text style={[styles.text, { color: danger ? colors.danger : colors.success }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.md, padding: space.md },
  text: { fontSize: 14, lineHeight: 20 },
});
