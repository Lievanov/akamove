import { Pressable, StyleSheet, Text, View } from "react-native";
import { LOCALES, useI18n } from "../i18n";
import { colors, radius, space } from "../lib/theme";

const NAMES = { en: "English", es: "Español" };

// EN / ES switch. Signed in, the choice is saved to the account.
export default function LanguageToggle() {
  const { locale, setLocale, t } = useI18n();
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={t("language")}>
      {LOCALES.map((value) => {
        const selected = value === locale;
        return (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={NAMES[value]}
            onPress={() => setLocale(value)}
            style={[styles.option, selected && styles.selected]}
          >
            <Text style={[styles.label, selected && { color: colors.white }]}>{value.toUpperCase()}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignSelf: "center", borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 2 },
  option: { minHeight: 36, minWidth: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.md - 2, paddingHorizontal: space.sm },
  selected: { backgroundColor: colors.dark },
  label: { fontSize: 13, fontWeight: "700", color: colors.muted },
});
