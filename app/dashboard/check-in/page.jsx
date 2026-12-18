"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { QrCode } from "lucide-react";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { Alert } from "@/app/components/ui/Alert";
import { Button } from "@/app/components/ui/Button";
import { Select } from "@/app/components/ui/Select";
import { useSelectedLocation } from "@/app/context/LocationContext";
import { getAllLocations } from "@/api/location/location";
import { getCurrentPeriod, getStudioToday, getTodaysClasses } from "@/api/dashboard/today";
import { lookupCheckin, parseCheckinQr, redeemCheckin } from "@/api/punch_pass/checkin";
import { formatDate, formatTime } from "@/app/components/utils/utils";

const NO_CLASS = "none";

// Minutes from now to a "HH:MM[:SS]" time today (negative = already started).
const minutesUntil = (time) => {
  const [h, m] = String(time).split(":").map(Number);
  const now = new Date();
  return h * 60 + m - (now.getHours() * 60 + now.getMinutes());
};

// The class a check-in most likely belongs to: starting within the next
// hour or started in the last 30 minutes, closest first.
const classHappeningNow = (classes) =>
  classes
    .map((c) => ({ c, diff: minutesUntil(c.time) }))
    .filter(({ diff }) => diff >= -30 && diff <= 60)
    .sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff))[0]?.c ?? null;

const SCAN_INTERVAL_MS = 200;

// Camera view that reports each QR code it reads (decoded with jsQR from
// video frames). The camera is off while `active` is false.
function QrCamera({ active, onCode, onError }) {
  const videoRef = useRef(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;

  useEffect(() => {
    if (!active) return;
    let stream = null;
    let timer = null;
    let cancelled = false;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });

    (async () => {
      try {
        const [{ default: jsQR }, media] = await Promise.all([
          import("jsqr"),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }),
        ]);
        stream = media;
        if (cancelled) return;
        const video = videoRef.current;
        video.srcObject = stream;
        await video.play();
        timer = setInterval(() => {
          if (video.readyState < video.HAVE_ENOUGH_DATA) return;
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const frame = context.getImageData(0, 0, canvas.width, canvas.height);
          const qr = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "dontInvert" });
          if (qr?.data) onCodeRef.current(qr.data);
        }, SCAN_INTERVAL_MS);
      } catch (err) {
        if (!cancelled) onError(err);
      }
    })();

    return () => {
      cancelled = true;
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [active, onError]);

  return (
    <div className="relative overflow-hidden rounded-xl bg-brand-dark">
      <video ref={videoRef} className="aspect-square w-full object-cover" muted playsInline />
      {!active && (
        <div className="absolute inset-0 flex items-center justify-center bg-brand-dark/80 text-sm text-white">
          Camera paused
        </div>
      )}
    </div>
  );
}

// Front-desk check-in: scan the QR a student shows from their punch pass
// in the aka Move app, confirm, and the punch is recorded (migration 026).
export default function CheckInPage() {
  const { selectedLocation } = useSelectedLocation();
  const [locations, setLocations] = useState([]);
  const [locationId, setLocationId] = useState("");
  const [todaysClasses, setTodaysClasses] = useState([]);
  const [classId, setClassId] = useState(NO_CLASS);

  // scanning → looking → confirm → saving → (done | error) → scanning
  const [step, setStep] = useState("scanning");
  const [code, setCode] = useState(null);
  const [checkin, setCheckin] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [cameraError, setCameraError] = useState(null);
  // The camera reports a code several times a second; handle one at a time.
  const handlingRef = useRef(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const [locs, today] = await Promise.all([getAllLocations(), getStudioToday()]);
      const current = await getCurrentPeriod(today.date);
      const classes =
        current?.period && current.isRunning ? await getTodaysClasses(current.period.id, today.weekday) : [];
      if (!active) return;
      setLocations(locs ?? []);
      setTodaysClasses(classes);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (selectedLocation?.id) setLocationId(selectedLocation.id);
    else if (locations.length === 1) setLocationId(locations[0].id);
  }, [selectedLocation?.id, locations]);

  const classesHere = todaysClasses.filter((c) => !locationId || c.locationId === locationId);

  useEffect(() => {
    setClassId(classHappeningNow(classesHere)?.classId ?? NO_CLASS);
    // Re-pick when the location or the day's classes change, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationId, todaysClasses]);

  const handleCode = useCallback(
    async (text) => {
      if (step !== "scanning" || handlingRef.current) return;
      const scanned = parseCheckinQr(text);
      if (!scanned) {
        setError("That QR code isn't an aka Move check-in code.");
        return;
      }
      handlingRef.current = true;
      setError(null);
      setResult(null);
      setStep("looking");
      setCode(scanned);
      const { checkin: found, error: lookupError } = await lookupCheckin(scanned);
      if (lookupError) {
        setError(lookupError);
        setStep("error");
        return;
      }
      setCheckin(found);
      setStep("confirm");
    },
    [step]
  );

  const handleCameraError = useCallback((err) => {
    console.error("Camera error", err);
    setCameraError(
      "Couldn't open the camera. Allow camera access for this site in your browser settings, then reload the page."
    );
  }, []);

  const confirm = async () => {
    setStep("saving");
    const { result: done, error: redeemError } = await redeemCheckin(code, {
      classId: classId === NO_CLASS ? null : classId,
      locationId,
    });
    if (redeemError) {
      setError(redeemError);
      setStep("error");
      return;
    }
    setResult(done);
    setCheckin(null);
    setCode(null);
    handlingRef.current = false;
    setStep("scanning");
  };

  const scanNext = () => {
    handlingRef.current = false;
    setError(null);
    setCheckin(null);
    setCode(null);
    setStep("scanning");
  };

  const classOptions = [
    { value: NO_CLASS, label: "No class" },
    ...classesHere.map((c) => ({ value: c.classId, label: `${formatTime(c.time)} · ${c.label}` })),
  ];

  return (
    <>
      <PageHeader title="Check-in" />
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-2">
        <div className="space-y-4">
          <p className="text-sm text-brand-dark/70">
            Ask the student to open their punch pass in the aka Move app and tap <strong>Check in</strong>, then
            point the camera at the QR code.
          </p>
          {cameraError ? (
            <Alert severity="error">{cameraError}</Alert>
          ) : (
            <QrCamera active={step === "scanning"} onCode={handleCode} onError={handleCameraError} />
          )}
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {locations.length > 1 && (
              <Select
                label="Location"
                value={locationId}
                onChange={setLocationId}
                options={locations.map((loc) => ({ value: loc.id, label: loc.name }))}
                placeholder="Pick a location"
              />
            )}
            <Select label="Class" value={classId} onChange={setClassId} options={classOptions} />
          </div>

          {result && (
            <Alert severity="success">
              <strong>{result.student_name}</strong> is checked in — {result.remaining} of {result.total_entries}{" "}
              {result.total_entries === 1 ? "class" : "classes"} left on {result.pass_name}.
            </Alert>
          )}

          {error && (
            <div className="space-y-3">
              <Alert severity="error">{error}</Alert>
              {step === "error" && (
                <Button variant="outline" onClick={scanNext}>
                  Scan another code
                </Button>
              )}
            </div>
          )}

          {step === "looking" && <p className="text-sm text-brand-dark/70">Checking the code…</p>}

          {checkin && (step === "confirm" || step === "saving") && (
            <div className="space-y-4 rounded-xl border border-brand-dark/10 bg-white p-5">
              <div>
                <p className="text-lg font-semibold text-brand-dark">{checkin.student_name}</p>
                <p className="text-sm text-brand-dark/70">
                  {checkin.pass_name} · {checkin.remaining} of {checkin.total_entries} left
                  {checkin.expires_on ? ` · expires ${formatDate(checkin.expires_on)}` : ""}
                </p>
              </div>
              <p className="text-sm text-brand-dark/70">
                Checking in uses 1 class from this pass
                {checkin.remaining === 1 ? " — it's the last one." : "."}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={confirm} disabled={step === "saving"}>
                  {step === "saving" ? "Checking in…" : `Check in ${checkin.student_name.split(" ")[0]}`}
                </Button>
                <Button variant="outline" onClick={scanNext} disabled={step === "saving"}>
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {step === "scanning" && !result && !error && (
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-brand-dark/20 p-5 text-sm text-brand-dark/70">
              <QrCode className="h-5 w-5 shrink-0" aria-hidden="true" />
              Waiting for a code…
            </div>
          )}
        </div>
      </div>
    </>
  );
}
