"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { useLocale, useTranslations } from "next-intl";
import supabase, { getUser } from "@/lib/supabase/client";
import TextInput from "@/app/components/ui/TextInput";
import { Button } from "@/app/components/ui/Button";
import { Alert } from "@/app/components/ui/Alert";
import LoadingScreen from "@/app/components/LoadingScreen";
import { AuthLayout, GoogleIcon, OrDivider } from "@/app/components/auth/AuthLayout";
import { useGoogleSignIn } from "@/app/components/landing/useGoogleSignIn";
import { useAuthErrorMessage } from "@/app/components/auth/useAuthErrorMessage";

const MIN_PASSWORD_LENGTH = 8;

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const signInWithGoogle = useGoogleSignIn();
  const t = useTranslations("auth");
  const authErrorMessage = useAuthErrorMessage();
  const locale = useLocale();

  const [mode, setMode] = useState(
    searchParams.get("mode") === "signup" ? "signup" : "signin"
  );
  const [checkingSession, setCheckingSession] = useState(true);
  const [error, setError] = useState(null);
  // After sign-up / reset request: "check your email" for this address.
  const [sentTo, setSentTo] = useState(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState(null);
  const [resendState, setResendState] = useState("idle");

  const {
    control,
    handleSubmit,
    getValues,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: { full_name: "", email: "", password: "" },
  });

  // Already signed in — nothing to do here.
  useEffect(() => {
    let isActive = true;
    getUser().then((user) => {
      if (!isActive) return;
      if (user?.id) router.replace("/dashboard");
      else setCheckingSession(false);
    });
    return () => {
      isActive = false;
    };
  }, [router]);

  const switchMode = (next) => {
    reset({ ...getValues(), password: "" });
    setError(null);
    setSentTo(null);
    setUnconfirmedEmail(null);
    setResendState("idle");
    setMode(next);
  };

  const onSubmit = async ({ full_name, email, password }) => {
    setError(null);
    setUnconfirmedEmail(null);
    const origin = window.location.origin;
    email = email.trim();

    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        if (error.code === "email_not_confirmed") {
          setUnconfirmedEmail(email);
          setError(t("errors.emailNotConfirmed"));
        } else if (error.code === "invalid_credentials") {
          setError(t("errors.invalidCredentials"));
        } else {
          setError(authErrorMessage(error));
        }
        return;
      }
      // dashboard/layout.jsx routes onward (onboarding, student bounce).
      router.replace("/dashboard");
      return;
    }

    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          // The confirmation link lands on the home page, which picks up
          // the session and sends them to /dashboard (→ onboarding).
          emailRedirectTo: `${origin}/`,
          // locale: the language of the emails Supabase sends them.
          data: { full_name: full_name.trim(), locale },
        },
      });
      if (error) {
        setError(authErrorMessage(error));
        return;
      }
      // With email confirmation on, Supabase answers a sign-up for an
      // existing address with a user that has no identities.
      if (data.user && data.user.identities?.length === 0) {
        setError(t("errors.accountExists"));
        return;
      }
      // Email confirmation turned off in Supabase: signed in already.
      if (data.session) {
        router.replace("/dashboard");
        return;
      }
      setSentTo(email);
      return;
    }

    // forgot
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/reset-password`,
    });
    if (error) {
      setError(authErrorMessage(error));
      return;
    }
    setSentTo(email);
  };

  const resendConfirmation = async () => {
    setResendState("sending");
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: unconfirmedEmail ?? sentTo,
      options: { emailRedirectTo: `${window.location.origin}/` },
    });
    setResendState(error ? "error" : "sent");
  };

  if (checkingSession) return <LoadingScreen />;

  const copy = {
    title: t(`${mode}.title`),
    subtitle: t(`${mode}.subtitle`),
    submit: t(`${mode}.submit`),
    submitting: t(`${mode}.submitting`),
  };

  if (sentTo) {
    return (
      <AuthLayout
        title={t("checkEmail.title")}
        subtitle={
          mode === "signup"
            ? t("checkEmail.signup", { email: sentTo })
            : t("checkEmail.forgot", { email: sentTo })
        }
        footer={
          <button type="button" className="font-medium text-brand-vermilion-deep hover:underline" onClick={() => switchMode("signin")}>
            {t("backToSignIn")}
          </button>
        }
      >
        {mode === "signup" && (
          <ResendLink state={resendState} onResend={resendConfirmation} />
        )}
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={copy.title}
      subtitle={copy.subtitle}
      footer={
        mode === "signup" ? (
          <>
            {t("haveAccount")}{" "}
            <button type="button" className="font-medium text-brand-vermilion-deep hover:underline" onClick={() => switchMode("signin")}>
              {t("signin.submit")}
            </button>
          </>
        ) : mode === "signin" ? (
          <>
            {t("newHere")}{" "}
            <button type="button" className="font-medium text-brand-vermilion-deep hover:underline" onClick={() => switchMode("signup")}>
              {t("createAccountLink")}
            </button>
          </>
        ) : (
          <button type="button" className="font-medium text-brand-vermilion-deep hover:underline" onClick={() => switchMode("signin")}>
            {t("backToSignIn")}
          </button>
        )
      }
    >
      {mode !== "forgot" && (
        <>
          <Button variant="outline" className="w-full" onClick={() => signInWithGoogle()}>
            <GoogleIcon />
            {t("google")}
          </Button>
          <OrDivider />
        </>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {mode === "signup" && (
          <TextInput
            property="full_name"
            label={t("fields.name")}
            control={control}
            errors={errors}
            required={t("fields.nameRequired")}
          />
        )}
        <TextInput
          property="email"
          label={t("fields.email")}
          type="email"
          control={control}
          errors={errors}
          required={t("fields.emailRequired")}
        />
        {mode !== "forgot" && (
          <div>
            <TextInput
              property="password"
              label={t("fields.password")}
              type="password"
              control={control}
              errors={errors}
              required={t("fields.passwordRequired")}
              rules={
                mode === "signup"
                  ? {
                      minLength: {
                        value: MIN_PASSWORD_LENGTH,
                        message: t("fields.passwordMin", { min: MIN_PASSWORD_LENGTH }),
                      },
                    }
                  : undefined
              }
            />
            {mode === "signin" && (
              <div className="mt-1 text-right">
                <button
                  type="button"
                  className="text-sm text-brand-dark/60 hover:text-brand-dark hover:underline"
                  onClick={() => switchMode("forgot")}
                >
                  {t("forgotLink")}
                </button>
              </div>
            )}
          </div>
        )}

        {error && <Alert severity="error">{error}</Alert>}
        {unconfirmedEmail && (
          <ResendLink state={resendState} onResend={resendConfirmation} />
        )}

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? copy.submitting : copy.submit}
        </Button>
      </form>

    </AuthLayout>
  );
}

function ResendLink({ state, onResend }) {
  const t = useTranslations("auth.resend");
  if (state === "sent") {
    return <p className="text-sm text-success">{t("sent")}</p>;
  }
  return (
    <p className="text-sm text-brand-dark/70">
      {t("prompt")}{" "}
      <button
        type="button"
        className="font-medium text-brand-vermilion-deep hover:underline disabled:opacity-50"
        disabled={state === "sending"}
        onClick={onResend}
      >
        {state === "sending" ? t("sending") : t("action")}
      </button>
      {state === "error" && <span className="text-danger"> {t("error")}</span>}
    </p>
  );
}

export default function LoginPage() {
  // useSearchParams needs a Suspense boundary for the static build.
  return (
    <Suspense fallback={<LoadingScreen />}>
      <LoginForm />
    </Suspense>
  );
}
