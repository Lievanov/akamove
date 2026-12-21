import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import { fetchStudios } from "../../lib/schedules";
import { useI18n } from "../../i18n";
import { colors, radius, space } from "../../lib/theme";
import TextField from "../../components/TextField";
import Notice from "../../components/Notice";

const SEARCH_DELAY_MS = 300;

// Every studio with a current schedule — public, signed in or out.
export default function Studios() {
  const { t, format } = useI18n();
  const [search, setSearch] = useState("");
  const [studios, setStudios] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isActive = true;
    const timer = setTimeout(() => {
      fetchStudios(search)
        .then((rows) => {
          if (!isActive) return;
          setStudios(rows);
          setError(null);
        })
        .catch((err) => {
          console.error("Error loading studios", err);
          if (isActive) setError("studios.loadError");
        });
    }, search ? SEARCH_DELAY_MS : 0);
    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [search]);

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      data={studios ?? []}
      keyExtractor={(studio) => studio.studio_id}
      ListHeaderComponent={
        <View style={{ gap: space.md }}>
          <TextField
            label={t("studios.search")}
            placeholder={t("studios.searchPlaceholder")}
            value={search}
            onChangeText={setSearch}
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
          {error ? <Notice>{t(error)}</Notice> : null}
          {studios === null && !error ? <ActivityIndicator color={colors.vermilionDeep} /> : null}
        </View>
      }
      ListEmptyComponent={
        studios !== null ? (
          <Text style={styles.empty}>
            {search ? t("studios.noMatch", { search: search.trim() }) : t("studios.none")}
          </Text>
        ) : null
      }
      renderItem={({ item }) => (
        <Link href={`/studios/${item.studio_id}`} asChild>
          <Pressable style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]} accessibilityRole="link">
            <Text style={styles.name}>{item.name}</Text>
            {item.locations?.length ? <Text style={styles.meta}>{item.locations.join(" · ")}</Text> : null}
            <Text style={styles.period}>
              {item.period_name ? `${item.period_name} · ` : ""}
              {format.dateRange(item.period_start, item.period_end)}
            </Text>
          </Pressable>
        </Link>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, backgroundColor: colors.bone },
  content: { padding: space.lg, gap: space.md },
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: space.lg, gap: space.xs },
  name: { fontSize: 18, fontWeight: "700", color: colors.dark },
  meta: { fontSize: 15, color: colors.muted },
  period: { fontSize: 14, color: colors.vermilionDeep, fontWeight: "600", marginTop: space.xs },
  empty: { fontSize: 15, color: colors.muted, textAlign: "center", marginTop: space.lg },
});
