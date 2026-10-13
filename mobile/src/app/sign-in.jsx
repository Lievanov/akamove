import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import supabase from "../lib/supabase";
import { authRedirectUrl, signInWithGoogle } from "../lib/authLinks";
import { colors, space } from "../lib/theme";
import Button from "../components/Button";
import TextField from "../components/TextField";
import Notice from "../components/Notice";

const MIN_PASSWORD_LENGTH = 8;
const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

const COPY = {
  signin: { title: "Welcome back", subtitle: "Sign in to see your classes and passes.", submit: "Sign in" },
  signup: {
    title: "Create your account",
    subtitle: "Use the email your studio has on file, so we can find your classes.",
    submit: "Create account",
  },
  forgot: { title: "Reset your password", subtitle: "We'll email you a link to choose a new one.", submit: "Send reset link" },
};

export default function SignIn() {
  const [mode, setMode] = useState("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  // After sign-up / reset request: "check your email" for this address.
  const [sentTo, setSentTo] = useState(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState(null);
  const [resendState, setResendState] = useState("idle");

  const switchMode = (next) => {
    setPassword("");
    setFieldErrors({});
    setError(null);
    setSentTo(null);
    setUnconfirmedEmail(null);
    setResendState("idle");
    setMode(next);
  };

  const validate = () => {
    const errors = {};
    if (mode === "signup" && !fullName.trim()) errors.fullName = "Enter your name.";
    if (!EMAIL_PATTERN.test(email.trim())) errors.email = "Enter a valid email.";
    if (mode !== "forgot" && password.length < (mode === "signup" ? MIN_PASSWORD_LENGTH : 1)) {
      errors.password = mode === "signup" ? `Use at least ${MIN_PASSWORD_LENGTH} characters.` : "Enter your password.";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const submit = async () => {
    setError(null);
    setUnconfirmedEmail(null);
    if (!validate()) return;
    setSubmitting(true);
    try {
      await (mode === "signin" ? signIn() : mode === "signup" ? signUp() : sendReset());
    } finally {
      setSubmitting(false);
    }
  };

  // On success the auth listener swaps this screen for the home screen.
  const signIn = async () => {
    const address = email.trim();
    const { error } = await supabase.auth.signInWithPassword({ email: address, password });
    if (!error) return;
    if (error.code === "email_not_confirmed") {
      setUnconfirmedEmail(address);
      setError("Confirm your email before signing in — check your inbox for the link.");
    } else if (error.code === "invalid_credentials") {
      setError("That email and password don't match. If you signed up with Google, use “Continue with Google”.");
    } else {
      setError(error.message);
    }
  };

  const signUp = async () => {
    const address = email.trim();
    const { data, error } = await supabase.auth.signUp({
      email: address,
      password,
      options: { emailRedirectTo: authRedirectUrl(), data: { full_name: fullName.trim() } },
    });
    if (error) {
      setError(error.message);
      return;
    }
    // With email confirmation on, Supabase answers a sign-up for an
    // existing address with a user that has no identities.
    if (data.user && data.user.identities?.length === 0) {
      setError("An account with this email already exists. Sign in instead, or use “Continue with Google” if that's how you joined.");
      return;
    }
    if (!data.session) setSentTo(address);
  };

  // The reset link opens the web app's /reset-password page.
  const sendReset = async () => {
    const address = email.trim();
    const { error } = await supabase.auth.resetPasswordForEmail(address, {
      redirectTo: `${process.env.EXPO_PUBLIC_WEB_URL}/reset-password`,
    });
    if (error) {
      setError(error.message);
      return;
    }
    setSentTo(address);
  };

  const resendConfirmation = async () => {
    setResendState("sending");
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: unconfirmedEmail ?? sentTo,
      options: { emailRedirectTo: authRedirectUrl() },
    });
    setResendState(error ? "error" : "sent");
  };

  const continueWithGoogle = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err.message ?? "Google sign-in didn't work. Try again.");
    } finally {
      setGoogleLoading(false);
    }
  };

  if (sentTo) {
    return (
      <Screen
        title="Check your email"
        subtitle={
          mode === "signup"
            ? `We sent a confirmation link to ${sentTo}. Open it on this phone to finish creating your account.`
            : `If an account exists for ${sentTo}, a password reset link is on its way.`
        }
      >
        {mode === "signup" && <ResendLink state={resendState} onResend={resendConfirmation} />}
        <Button variant="link" title="Back to sign in" onPress={() => switchMode("signin")} />
      </Screen>
    );
  }

  const copy = COPY[mode];

  return (
    <Screen title={copy.title} subtitle={copy.subtitle}>
      {error ? <Notice>{error}</Notice> : null}
      {unconfirmedEmail ? <ResendLink state={resendState} onResend={resendConfirmation} /> : null}

      {mode !== "forgot" && (
        <>
          <Button
            variant="secondary"
            title="Continue with Google"
            onPress={continueWithGoogle}
            loading={googleLoading}
            disabled={submitting}
          />
          <View style={styles.divider}>
            <View style={styles.rule} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.rule} />
          </View>
        </>
      )}

      {mode === "signup" && (
        <TextField
          label="Full name"
          value={fullName}
          onChangeText={setFullName}
          autoComplete="name"
          textContentType="name"
          error={fieldErrors.fullName}
        />
      )}
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        error={fieldErrors.email}
      />
      {mode !== "forgot" && (
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          textContentType={mode === "signup" ? "newPassword" : "password"}
          onSubmitEditing={submit}
          error={fieldErrors.password}
        />
      )}
      {mode === "signin" && (
        <View style={styles.forgot}>
          <Button variant="link" title="Forgot password?" onPress={() => switchMode("forgot")} />
        </View>
      )}

      <Button title={copy.submit} onPress={submit} loading={submitting} disabled={googleLoading} />

      <View style={styles.footer}>
        {mode === "signin" ? (
          <>
            <Text style={styles.footerText}>New to aka Move?</Text>
            <Button variant="link" title="Create an account" onPress={() => switchMode("signup")} />
          </>
        ) : (
          <>
            <Text style={styles.footerText}>{mode === "signup" ? "Already have an account?" : "Remembered it?"}</Text>
            <Button variant="link" title="Sign in" onPress={() => switchMode("signin")} />
          </>
        )}
      </View>
      {mode === "signin" && (
        <Button variant="link" title="Browse studio schedules without an account" onPress={() => router.push("/studios")} />
      )}
    </Screen>
  );
}

function Screen({ title, subtitle, children }) {
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.brand}>aka Move</Text>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
          <View style={styles.form}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ResendLink({ state, onResend }) {
  if (state === "sent") return <Notice tone="success">Sent — check your inbox.</Notice>;
  return (
    <>
      {state === "error" && <Notice>Couldn't resend the email. Try again in a minute.</Notice>}
      <Button
        variant="link"
        title="Resend confirmation email"
        onPress={onResend}
        loading={state === "sending"}
      />
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream },
  scroll: { flexGrow: 1, justifyContent: "center", padding: space.lg },
  brand: { fontSize: 18, fontWeight: "700", color: colors.pinkDeep, marginBottom: space.lg },
  title: { fontSize: 28, fontWeight: "700", color: colors.dark },
  subtitle: { fontSize: 16, lineHeight: 22, color: colors.muted, marginTop: space.sm },
  form: { gap: space.md, marginTop: space.lg },
  divider: { flexDirection: "row", alignItems: "center", gap: space.sm },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  dividerText: { color: colors.muted, fontSize: 14 },
  forgot: { alignItems: "flex-end", marginTop: -space.sm },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "center", flexWrap: "wrap" },
  footerText: { color: colors.muted, fontSize: 15 },
});
