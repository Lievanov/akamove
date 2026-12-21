import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useKeepAwake } from "expo-keep-awake";
import QRCode from "react-native-qrcode-svg";
import { CHECKIN_PREFIX, checkinErrorKey, checkinStatus, issueCheckin } from "../lib/checkin";
import { colors, radius, space } from "../lib/theme";
import Button from "../components/Button";
import Notice from "../components/Notice";
import { useI18n } from "../i18n";

const POLL_MS = 2000;
// Ask for the next code a little before the current one expires.
const REFRESH_BEFORE_MS = 5000;

// Shows a QR for the front desk to scan. The code changes every minute
// until it's scanned; then this waits for staff to confirm the punch.
export default function CheckIn() {
  useKeepAwake();
  const { t } = useI18n();
  const { studio, studioName } = useLocalSearchParams();
  const [code, setCode] = useState(null);
  // pending → scanned → used, or expired / error
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(null);
  const codeRef = useRef(null);
  const issuingRef = useRef(false);

  const newCode = useCallback(async () => {
    if (issuingRef.current) return;
    issuingRef.current = true;
    try {
      const issued = await issueCheckin(studio);
      codeRef.current = issued;
      setCode(issued);
      setStatus("pending");
      setError(null);
    } catch (err) {
      console.error("Error issuing check-in code", err);
      setError(checkinErrorKey(err));
      setStatus("error");
    } finally {
      issuingRef.current = false;
    }
  }, [studio]);

  // Issue a code, then poll its status and rotate it while the screen is
  // open; stop when leaving the screen.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      newCode();

      const timer = setInterval(async () => {
        const current = codeRef.current;
        if (!active || !current) return;
        const msLeft = new Date(current.expires_at).getTime() - Date.now();
        setSecondsLeft(Math.max(Math.ceil(msLeft / 1000), 0));
        try {
          const next = await checkinStatus(current.token);
          if (!active || codeRef.current !== current) return;
          if (next.status === "used") {
            codeRef.current = null;
            setResult(next);
            setStatus("used");
          } else if (next.status === "scanned") {
            setStatus("scanned");
          } else if (next.status === "expired") {
            codeRef.current = null;
            setStatus("expired");
          } else if (msLeft < REFRESH_BEFORE_MS) {
            newCode();
          }
        } catch (err) {
          console.error("Error checking check-in status", err);
        }
      }, POLL_MS);

      return () => {
        active = false;
        codeRef.current = null;
        clearInterval(timer);
      };
    }, [newCode])
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {studioName ? <Text style={styles.studio}>{studioName}</Text> : null}

      {status === "loading" ? <ActivityIndicator color={colors.vermilionDeep} style={{ marginTop: space.xl }} /> : null}

      {status === "error" ? (
        <>
          <Notice>{t(error)}</Notice>
          <Button title={t("checkin.tryAgain")} onPress={newCode} />
        </>
      ) : null}

      {(status === "pending" || status === "scanned") && code ? (
        <>
          <Text style={styles.title} accessibilityRole="header">
            {status === "scanned" ? t("checkin.scanned") : t("checkin.show")}
          </Text>
          <View style={[styles.qrCard, status === "scanned" && { opacity: 0.4 }]}>
            <QRCode value={`${CHECKIN_PREFIX}${code.token}`} size={240} color={colors.dark} backgroundColor={colors.white} />
          </View>
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            {status === "scanned"
              ? t("checkin.confirming")
              : secondsLeft != null
                ? t("checkin.refreshesIn", { seconds: secondsLeft })
                : t("checkin.refreshes")}
          </Text>
        </>
      ) : null}

      {status === "expired" ? (
        <>
          <Notice>{t("checkin.expired")}</Notice>
          <Button title={t("checkin.newCode")} onPress={newCode} />
        </>
      ) : null}

      {status === "used" && result ? (
        <View style={styles.done} accessibilityLiveRegion="polite">
          <Text style={styles.doneTitle} accessibilityRole="header">
            {t("checkin.done")}
          </Text>
          <Text style={styles.doneBalance}>
            {t("checkin.left", { count: result.remaining, pass: result.pass_name })}
          </Text>
          <Button title={t("checkin.doneButton")} onPress={() => router.back()} />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bone },
  content: { padding: space.lg, gap: space.lg, alignItems: "stretch" },
  studio: { fontSize: 15, fontWeight: "600", color: colors.muted, textAlign: "center" },
  title: { fontSize: 24, fontWeight: "700", color: colors.dark, textAlign: "center" },
  qrCard: {
    alignSelf: "center",
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: space.lg,
  },
  hint: { fontSize: 15, lineHeight: 21, color: colors.muted, textAlign: "center" },
  done: { backgroundColor: colors.white, borderRadius: radius.lg, padding: space.xl, gap: space.md, alignItems: "stretch" },
  doneTitle: { fontSize: 26, fontWeight: "800", color: colors.success, textAlign: "center" },
  doneBalance: { fontSize: 17, color: colors.dark, textAlign: "center" },
});
