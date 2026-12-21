import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { fetchMyPasses } from "../lib/passes";
import { colors, space } from "../lib/theme";
import PassCard from "../components/PassCard";
import Notice from "../components/Notice";
import { useI18n } from "../i18n";

// All of the student's punch passes, active first, with their punches.
export default function Passes() {
  const { t } = useI18n();
  const [passes, setPasses] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setPasses(await fetchMyPasses());
      setError(null);
    } catch (err) {
      console.error("Error loading punch passes", err);
      setError("passes.loadError");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const multipleStudios = new Set((passes ?? []).map((pass) => pass.studio_id)).size > 1;
  const active = (passes ?? []).filter((pass) => pass.status === "active");
  const past = (passes ?? []).filter((pass) => pass.status !== "active");

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.vermilionDeep} />}
    >
      {error ? <Notice>{t(error)}</Notice> : null}
      {passes === null && !error ? <ActivityIndicator color={colors.vermilionDeep} style={{ marginTop: space.xl }} /> : null}

      {passes?.length === 0 ? (
        <Text style={styles.empty}>
          {t("passes.empty")}
        </Text>
      ) : null}

      {active.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t("passes.active")}</Text>
          {active.map((pass) => (
            <PassCard key={pass.id} pass={pass} showStudio={multipleStudios} showHistory />
          ))}
        </View>
      ) : null}

      {past.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t("passes.past")}</Text>
          {past.map((pass) => (
            <PassCard key={pass.id} pass={pass} showStudio={multipleStudios} showHistory />
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bone },
  content: { padding: space.lg, gap: space.lg },
  section: { gap: space.md },
  sectionTitle: { fontSize: 14, fontWeight: "600", color: colors.muted, textTransform: "uppercase", letterSpacing: 0.5 },
  empty: { fontSize: 15, lineHeight: 21, color: colors.muted, textAlign: "center", marginTop: space.lg },
});
