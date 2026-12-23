import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { fetchSchedule } from "../../lib/schedules";
import { useI18n } from "../../i18n";
import { colors, radius, space } from "../../lib/theme";
import Notice from "../../components/Notice";

// One studio's public schedule: current period (and the next one when
// it's already set up), its prices, and its classes by day.
export default function StudioSchedule() {
  const { id } = useLocalSearchParams();
  const { t, format } = useI18n();
  // undefined = loading, null = studio has no current schedule.
  const [schedule, setSchedule] = useState(undefined);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [periodIndex, setPeriodIndex] = useState(0);
  const [locationId, setLocationId] = useState(null);

  const load = useCallback(async () => {
    try {
      setSchedule(await fetchSchedule(id));
      setError(null);
    } catch (err) {
      console.error("Error loading schedule", err);
      setError("schedule.loadError");
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const period = schedule?.periods[periodIndex] ?? schedule?.periods[0];
  const locations = schedule?.locations ?? [];
  const events = schedule?.events ?? [];

  const days = useMemo(() => {
    const slots = (period?.slots ?? []).filter((slot) => !locationId || slot.location_id === locationId);
    const byDay = [];
    for (const slot of slots) {
      const last = byDay[byDay.length - 1];
      if (last?.day === slot.day_of_week) last.slots.push(slot);
      else byDay.push({ day: slot.day_of_week, slots: [slot] });
    }
    return byDay;
  }, [period, locationId]);

  return (
    <>
      <Stack.Screen options={{ title: schedule?.studio.name ?? t("titles.schedule") }} />
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.vermilionDeep} />}
      >
        {error ? <Notice>{t(error)}</Notice> : null}

        {schedule === undefined && !error ? (
          <ActivityIndicator color={colors.vermilionDeep} style={{ marginTop: space.xl }} />
        ) : null}

        {schedule === null ? (
          <Text style={styles.empty}>{t("schedule.none")}</Text>
        ) : null}

        {period ? (
          <>
            <View>
              <Text style={styles.title} accessibilityRole="header">
                {schedule.studio.name}
              </Text>
              <Text style={styles.subtitle}>
                {period.name ? `${period.name} · ` : ""}
                {format.dateRange(period.start_date, period.end_date)}
              </Text>
            </View>

            {schedule.periods.length > 1 && (
              <ChipRow>
                {schedule.periods.map((p, index) => (
                  <Chip
                    key={p.id}
                    label={p.name || format.dateRange(p.start_date, p.end_date)}
                    selected={period.id === p.id}
                    onPress={() => setPeriodIndex(index)}
                  />
                ))}
              </ChipRow>
            )}

            {period.prices.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>{t("schedule.prices")}</Text>
                {period.prices.map((price, index) => (
                  <View key={index} style={styles.priceRow}>
                    <Text style={styles.body}>{index === period.prices.length - 1 && period.prices.length > 1
                        ? t("schedule.classesPlus", { count: index + 1 })
                        : t("schedule.classes", { count: index + 1 })}</Text>
                    <Text style={styles.price}>{format.price(price)}</Text>
                  </View>
                ))}
              </View>
            )}

            {locations.length > 1 && (
              <ChipRow>
                <Chip label={t("schedule.allLocations")} selected={!locationId} onPress={() => setLocationId(null)} />
                {locations.map((location) => (
                  <Chip
                    key={location.id}
                    label={location.name}
                    selected={locationId === location.id}
                    onPress={() => setLocationId(location.id)}
                  />
                ))}
              </ChipRow>
            )}

            {days.length === 0 ? (
              <Text style={styles.empty}>{t("schedule.noClasses")}</Text>
            ) : (
              days.map(({ day, slots }) => (
                <View key={day} style={styles.card}>
                  <Text style={styles.sectionTitle}>{t(`days.${day}`)}</Text>
                  {slots.map((slot) => (
                    <View key={slot.id} style={styles.slot}>
                      <Text style={styles.time}>{format.time(slot.class_time)}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.className}>{slot.class_name}</Text>
                        <Text style={styles.body}>
                          {[slot.class_type, slot.level != null && t("schedule.level", { level: slot.level }), locations.length > 1 && !locationId && slot.location_name]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              ))
            )}

            {events.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>{t("schedule.events")}</Text>
                {events.map((event) => (
                  <View key={event.id} style={styles.slot}>
                    <Text style={styles.time}>{format.day(event.date)}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.className}>{event.name}</Text>
                      <Text style={styles.body}>
                        {t("schedule.eventPrices", {
                          advance: format.price(event.advance_price),
                          dayOf: format.price(event.day_of_price),
                        })}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {locations.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>{t("schedule.locations", { count: locations.length })}</Text>
                {locations.map((location) => (
                  <View key={location.id}>
                    <Text style={styles.className}>{location.name}</Text>
                    <Text style={styles.body}>{location.address}</Text>
                  </View>
                ))}
              </View>
            )}
          </>
        ) : null}
      </ScrollView>
    </>
  );
}

function ChipRow({ children }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
      {children}
    </ScrollView>
  );
}

function Chip({ label, selected, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipLabel, selected && { color: colors.white }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bone },
  content: { padding: space.lg, gap: space.md },
  title: { fontSize: 26, fontWeight: "700", color: colors.dark },
  subtitle: { fontSize: 15, color: colors.vermilionDeep, fontWeight: "600", marginTop: space.xs },
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: space.lg, gap: space.md },
  sectionTitle: { fontSize: 13, fontWeight: "700", color: colors.muted, textTransform: "uppercase", letterSpacing: 0.5 },
  priceRow: { flexDirection: "row", justifyContent: "space-between" },
  price: { fontSize: 16, fontWeight: "700", color: colors.dark },
  slot: { flexDirection: "row", gap: space.md },
  time: { width: 76, fontSize: 15, fontWeight: "600", color: colors.dark },
  className: { fontSize: 16, fontWeight: "600", color: colors.dark },
  body: { fontSize: 14, lineHeight: 20, color: colors.muted },
  empty: { fontSize: 15, color: colors.muted, textAlign: "center", marginTop: space.lg },
  chip: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: space.md,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  chipSelected: { backgroundColor: colors.vermilionDeep, borderColor: colors.vermilionDeep },
  chipLabel: { fontSize: 14, fontWeight: "600", color: colors.dark },
});
