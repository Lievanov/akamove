import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Redirect } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { colors } from "../lib/theme";

// Deep-link target for Google sign-in and email confirmation links
// (see lib/authLinks). _layout turns the URL into a session; this waits
// for it, and falls back to sign-in if the link carried none (expired
// or already used).
export default function AuthCallback() {
  const { session } = useAuth();
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setGaveUp(true), 5000);
    return () => clearTimeout(timer);
  }, []);

  if (session) return <Redirect href="/" />;
  if (gaveUp) return <Redirect href="/sign-in" />;
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <ActivityIndicator color={colors.vermilionDeep} />
    </View>
  );
}
