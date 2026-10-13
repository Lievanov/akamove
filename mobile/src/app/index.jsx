import { useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Link, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../context/AuthContext";
import { colors, radius, space } from "../lib/theme";
import Button from "../components/Button";
import Notice from "../components/Notice";

// Home: the studios this student belongs to. Studios find a student by
// the email on their student record (link_student_account, migration 023).
export default function Home() {
  const { user, studios, studiosError, refreshStudios, signOut } = useAuth();
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await refreshStudios();
    setRefreshing(false);
  };

  const firstName = studios?.[0]?.first_name ?? user?.user_metadata?.full_name?.split(" ")[0];

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.pinkDeep} />}
      >
        <Text style={styles.title} accessibilityRole="header">
          {firstName ? `Hi, ${firstName}` : "Hi there"}
        </Text>

        {studiosError ? <Notice>{studiosError}</Notice> : null}

        {studios === null ? (
          <ActivityIndicator color={colors.pinkDeep} style={{ marginTop: space.xl }} />
        ) : studios.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>We couldn't find you at a studio yet</Text>
            <Text style={styles.body}>
              Ask your studio to add you as a student with this email:
            </Text>
            <Text style={styles.email}>{user?.email}</Text>
            <Text style={styles.body}>Then pull down to refresh.</Text>
          </View>
        ) : (
          <View style={{ gap: space.md }}>
            <Text style={styles.section}>Your {studios.length === 1 ? "studio" : "studios"}</Text>
            {studios.map((studio) => (
              <Link key={studio.student_id} href={`/studios/${studio.studio_id}`} asChild>
                <Pressable style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]} accessibilityRole="link">
                  <Text style={styles.cardTitle}>{studio.studio_name}</Text>
                  <Text style={styles.body}>
                    {studio.first_name} {studio.last_name}
                  </Text>
                  <Text style={styles.cardLink}>See schedule</Text>
                </Pressable>
              </Link>
            ))}
          </View>
        )}

        <Button variant="secondary" title="Browse studios" onPress={() => router.push("/studios")} />

        <View style={styles.footer}>
          <Text style={styles.signedInAs}>Signed in as {user?.email}</Text>
          <Button variant="secondary" title="Sign out" onPress={signOut} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream },
  scroll: { flexGrow: 1, padding: space.lg, gap: space.lg },
  title: { fontSize: 28, fontWeight: "700", color: colors.dark },
  section: { fontSize: 14, fontWeight: "600", color: colors.muted, textTransform: "uppercase", letterSpacing: 0.5 },
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  cardTitle: { fontSize: 18, fontWeight: "700", color: colors.dark },
  body: { fontSize: 15, lineHeight: 21, color: colors.muted },
  cardLink: { fontSize: 15, fontWeight: "600", color: colors.pinkDeep },
  email: { fontSize: 16, fontWeight: "600", color: colors.dark },
  footer: { marginTop: "auto", gap: space.sm },
  signedInAs: { fontSize: 13, color: colors.muted, textAlign: "center" },
});
