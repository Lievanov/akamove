import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Link, router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../context/AuthContext";
import { colors, radius, space } from "../lib/theme";
import Button from "../components/Button";
import Notice from "../components/Notice";
import PassCard from "../components/PassCard";
import { fetchMyPasses } from "../lib/passes";
import { useI18n } from "../i18n";
import LanguageToggle from "../components/LanguageToggle";

// Home: the studios this student belongs to and the punch pass in use at
// each. Studios find a student by the email on their student record
// (link_student_account, migration 023).
export default function Home() {
  const { user, studios, studiosError, refreshStudios, signOut } = useAuth();
  const { t } = useI18n();
  const [refreshing, setRefreshing] = useState(false);
  const [passes, setPasses] = useState([]);

  const loadPasses = useCallback(async () => {
    try {
      setPasses(await fetchMyPasses());
    } catch (err) {
      console.error("Error loading punch passes", err);
    }
  }, []);

  // Studios are linked first (on sign-in), then their passes can load.
  // Reloads when coming back to home, so a new punch shows up.
  const linked = studios !== null;
  useFocusEffect(
    useCallback(() => {
      if (linked) loadPasses();
    }, [linked, loadPasses])
  );

  const refresh = async () => {
    setRefreshing(true);
    await refreshStudios();
    await loadPasses();
    setRefreshing(false);
  };

  const passesInUse = passes.filter((pass) => pass.in_use);

  const firstName = studios?.[0]?.first_name ?? user?.user_metadata?.full_name?.split(" ")[0];

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.vermilionDeep} />}
      >
        <Text style={styles.title} accessibilityRole="header">
          {firstName ? t("home.hi", { name: firstName }) : t("home.hiThere")}
        </Text>

        {studiosError ? <Notice>{t(studiosError)}</Notice> : null}

        {studios === null ? (
          <ActivityIndicator color={colors.vermilionDeep} style={{ marginTop: space.xl }} />
        ) : studios.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t("home.notFoundTitle")}</Text>
            <Text style={styles.body}>
              {t("home.notFoundBody")}
            </Text>
            <Text style={styles.email}>{user?.email}</Text>
            <Text style={styles.body}>{t("home.notFoundRefresh")}</Text>
          </View>
        ) : (
          <View style={{ gap: space.md }}>
            <Text style={styles.section}>{t("home.yourStudios", { count: studios.length })}</Text>
            {studios.map((studio) => (
              <Link key={studio.student_id} href={`/studios/${studio.studio_id}`} asChild>
                <Pressable style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]} accessibilityRole="link">
                  <Text style={styles.cardTitle}>{studio.studio_name}</Text>
                  <Text style={styles.body}>
                    {studio.first_name} {studio.last_name}
                  </Text>
                  <Text style={styles.cardLink}>{t("home.seeSchedule")}</Text>
                </Pressable>
              </Link>
            ))}
          </View>
        )}

        {passes.length > 0 ? (
          <View style={{ gap: space.md }}>
            <Text style={styles.section}>{t("home.passes", { count: passesInUse.length })}</Text>
            {passesInUse.length > 0 ? (
              passesInUse.map((pass) => <PassCard key={pass.id} pass={pass} showStudio={(studios?.length ?? 0) > 1} />)
            ) : (
              <View style={styles.card}>
                <Text style={styles.body}>{t("home.noneLeft")}</Text>
              </View>
            )}
            <Button variant="link" title={t("home.allPasses")} onPress={() => router.push("/passes")} />
          </View>
        ) : null}

        <Button variant="secondary" title={t("home.browse")} onPress={() => router.push("/studios")} />

        <View style={styles.footer}>
          <Text style={styles.signedInAs}>{t("home.signedInAs", { email: user?.email })}</Text>
          <Button variant="secondary" title={t("home.signOut")} onPress={signOut} />
          <LanguageToggle />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bone },
  scroll: { flexGrow: 1, padding: space.lg, gap: space.lg },
  title: { fontSize: 28, fontWeight: "700", color: colors.dark },
  section: { fontSize: 14, fontWeight: "600", color: colors.muted, textTransform: "uppercase", letterSpacing: 0.5 },
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  cardTitle: { fontSize: 18, fontWeight: "700", color: colors.dark },
  body: { fontSize: 15, lineHeight: 21, color: colors.muted },
  cardLink: { fontSize: 15, fontWeight: "600", color: colors.vermilionDeep },
  email: { fontSize: 16, fontWeight: "600", color: colors.dark },
  footer: { marginTop: "auto", gap: space.sm },
  signedInAs: { fontSize: 13, color: colors.muted, textAlign: "center" },
});
