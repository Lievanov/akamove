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
import LanguageToggle from "../components/LanguageToggle";
import { useI18n } from "../i18n";

const MIN_PASSWORD_LENGTH = 8;
const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

// Supabase's error codes we have wording for; anything else is shown
// after a generic lead-in.
const SUPABASE_ERRORS = [
  "same_password",
  "weak_password",
  "over_email_send_rate_limit",
  "over_request_rate_limit",
  "email_address_invalid",
  "signup_disabled",
];

export default function SignIn() {
  const { t, locale } = useI18n();
  const authError = (error) =>
    SUPABASE_ERRORS.includes(error?.code)
      ? t(`auth.supabaseErrors.${error.code}`)
      : t("auth.supabaseErrors.fallback", { message: error?.message ?? "" });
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
    if (mode === "signup" && !fullName.trim()) errors.fullName = t("auth.errors.name");
    if (!EMAIL_PATTERN.test(email.trim())) errors.email = t("auth.errors.email");
    if (mode !== "forgot" && password.length < (mode === "signup" ? MIN_PASSWORD_LENGTH : 1)) {
      errors.password =
        mode === "signup" ? t("auth.errors.passwordMin", { min: MIN_PASSWORD_LENGTH }) : t("auth.errors.password");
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
      setError(t("auth.errors.emailNotConfirmed"));
    } else if (error.code === "invalid_credentials") {
      setError(t("auth.errors.invalidCredentials"));
    } else {
      setError(authError(error));
    }
  };

  const signUp = async () => {
    const address = email.trim();
    const { data, error } = await supabase.auth.signUp({
      email: address,
      password,
      // locale: the language of the emails Supabase sends this account.
      options: { emailRedirectTo: authRedirectUrl(), data: { full_name: fullName.trim(), locale } },
    });
    if (error) {
      setError(authError(error));
      return;
    }
    // With email confirmation on, Supabase answers a sign-up for an
    // existing address with a user that has no identities.
    if (data.user && data.user.identities?.length === 0) {
      setError(t("auth.errors.accountExists"));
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
      setError(authError(error));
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
      setError(t("auth.errors.google"));
    } finally {
      setGoogleLoading(false);
    }
  };

  if (sentTo) {
    return (
      <Screen
        title={t("auth.checkEmail.title")}
        subtitle={t(mode === "signup" ? "auth.checkEmail.signup" : "auth.checkEmail.forgot", { email: sentTo })}
      >
        {mode === "signup" && <ResendLink state={resendState} onResend={resendConfirmation} />}
        <Button variant="link" title={t("auth.backToSignIn")} onPress={() => switchMode("signin")} />
      </Screen>
    );
  }

  return (
    <Screen title={t(`auth.${mode}.title`)} subtitle={t(`auth.${mode}.subtitle`)}>
      {error ? <Notice>{error}</Notice> : null}
      {unconfirmedEmail ? <ResendLink state={resendState} onResend={resendConfirmation} /> : null}

      {mode !== "forgot" && (
        <>
          <Button
            variant="secondary"
            title={t("auth.google")}
            onPress={continueWithGoogle}
            loading={googleLoading}
            disabled={submitting}
          />
          <View style={styles.divider}>
            <View style={styles.rule} />
            <Text style={styles.dividerText}>{t("auth.or")}</Text>
            <View style={styles.rule} />
          </View>
        </>
      )}

      {mode === "signup" && (
        <TextField
          label={t("auth.fields.name")}
          value={fullName}
          onChangeText={setFullName}
          autoComplete="name"
          textContentType="name"
          error={fieldErrors.fullName}
        />
      )}
      <TextField
        label={t("auth.fields.email")}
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
          label={t("auth.fields.password")}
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
          <Button variant="link" title={t("auth.forgotLink")} onPress={() => switchMode("forgot")} />
        </View>
      )}

      <Button title={t(`auth.${mode}.submit`)} onPress={submit} loading={submitting} disabled={googleLoading} />

      <View style={styles.footer}>
        {mode === "signin" ? (
          <>
            <Text style={styles.footerText}>{t("auth.newHere")}</Text>
            <Button variant="link" title={t("auth.createAccount")} onPress={() => switchMode("signup")} />
          </>
        ) : (
          <>
            <Text style={styles.footerText}>{t(mode === "signup" ? "auth.haveAccount" : "auth.remembered")}</Text>
            <Button variant="link" title={t("auth.signInLink")} onPress={() => switchMode("signin")} />
          </>
        )}
      </View>
      {mode === "signin" && (
        <Button variant="link" title={t("auth.browse")} onPress={() => router.push("/studios")} />
      )}
    </Screen>
  );
}

function Screen({ title, subtitle, children }) {
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.top}>
            <Text style={styles.brand}>RitmoPass</Text>
            <LanguageToggle />
          </View>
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
  const { t } = useI18n();
  if (state === "sent") return <Notice tone="success">{t("auth.resend.sent")}</Notice>;
  return (
    <>
      {state === "error" && <Notice>{t("auth.resend.error")}</Notice>}
      <Button
        variant="link"
        title={t("auth.resend.action")}
        onPress={onResend}
        loading={state === "sending"}
      />
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bone },
  scroll: { flexGrow: 1, justifyContent: "center", padding: space.lg },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: space.lg },
  brand: { fontSize: 18, fontWeight: "700", color: colors.vermilionDeep },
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
