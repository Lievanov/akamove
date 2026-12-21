import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Linking from "expo-linking";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { LocaleProvider, useI18n, useLocaleSync } from "../i18n";
import { createSessionFromUrl, isAuthUrl } from "../lib/authLinks";
import { colors } from "../lib/theme";

const headerOptions = {
  headerShown: true,
  headerTintColor: colors.vermilionDeep,
  headerTitleStyle: { color: colors.dark },
  headerStyle: { backgroundColor: colors.bone },
  headerShadowVisible: false,
  headerBackButtonDisplayMode: "minimal",
};

function RootStack() {
  const { session, loading } = useAuth();
  const { t } = useI18n();
  useLocaleSync(session?.user?.id);

  // An email confirmation link opened on this phone lands here with the
  // session in the URL.
  const url = Linking.useLinkingURL();
  useEffect(() => {
    if (isAuthUrl(url)) {
      createSessionFromUrl(url).catch((error) => console.error("Error opening sign-in link", error));
    }
  }, [url]);

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bone }}>
        <ActivityIndicator color={colors.vermilionDeep} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bone } }}>
      <Stack.Protected guard={Boolean(session)}>
        <Stack.Screen name="index" />
        <Stack.Screen name="passes" options={{ ...headerOptions, title: t("titles.passes") }} />
        <Stack.Screen name="check-in" options={{ ...headerOptions, title: t("titles.checkIn"), presentation: "modal" }} />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Screen name="auth-callback" />
      {/* Public: browsable signed in or out (migration 024). */}
      <Stack.Screen name="studios/index" options={{ ...headerOptions, title: t("titles.studios") }} />
      <Stack.Screen name="studios/[id]" options={{ ...headerOptions, title: "" }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <LocaleProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <RootStack />
      </AuthProvider>
    </LocaleProvider>
  );
}
