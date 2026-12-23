"use client";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, QrCode } from "lucide-react";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { Alert } from "@/app/components/ui/Alert";
import { Button } from "@/app/components/ui/Button";
import { Select } from "@/app/components/ui/Select";
import { useSelectedLocation } from "@/app/context/LocationContext";
import { getAllLocations } from "@/api/location/location";
import { getCurrentPeriod, getStudioToday, getTodaysClasses } from "@/api/dashboard/today";
import { getPaidStatus } from "@/api/dashboard/frontDesk";
import { checkInStudent } from "@/api/booking/booking";
import { getStudentById } from "@/api/student/students";
import Link from "next/link";
import CheckInActions from "@/app/components/frontdesk/CheckInActions";
import PersonCard from "@/app/components/frontdesk/PersonCard";
import StudentSearch, { studentName } from "@/app/components/frontdesk/StudentSearch";
import { Toast } from "@/app/components/ui/Toast";
import { useFlashAlert } from "@/app/components/utils/useFlashAlert";
import { lookupCheckin, parseCheckinQr, redeemCheckin } from "@/api/punch_pass/checkin";
import { useFormat } from "@/app/components/utils/useFormat";
import { paymentHref } from "@/lib/returnTo";

const NO_CLASS = "none";
// Remembers, on this device, that the desk scans QR codes.
const CAMERA_KEY = "checkinCamera";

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
  const t = useTranslations("checkin");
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
          {t("cameraPaused")}
        </div>
      )}
    </div>
  );
}

// Front-desk check-in. By name first: find the student, see whether
// they're paid up, then use a punch pass entry or take a payment. Or scan
// the QR a student shows from their pass in the RitmoPass app (migration
// 026); the camera only opens when asked, and stays on for that device.
export default function CheckInPage() {
  const t = useTranslations("checkin");
  const tc = useTranslations("common");
  const { formatDate, formatTime } = useFormat();
  const tBooking = useTranslations("bookingErrors");
  const [alert, setAlert] = useFlashAlert();
  const { selectedLocation, setSelectedLocation } = useSelectedLocation();
  const [locations, setLocations] = useState([]);
  const [locationId, setLocationId] = useState("");
  const [todaysClasses, setTodaysClasses] = useState([]);
  const [classesError, setClassesError] = useState(false);
  // The slot picked, not the class: one class can run twice in a day.
  const [slotId, setSlotId] = useState(NO_CLASS);

  // scanning → looking → confirm → saving → (done | error) → scanning
  const [step, setStep] = useState("scanning");
  const [code, setCode] = useState(null);
  const [checkin, setCheckin] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [cameraError, setCameraError] = useState(null);
  const [cameraOn, setCameraOn] = useState(false);
  // Checking in by name: the student picked, and what getPaidStatus says.
  const [person, setPerson] = useState(null);
  const [personStatus, setPersonStatus] = useState(null);
  const [personError, setPersonError] = useState(null);
  const [personSaving, setPersonSaving] = useState(false);
  const personRef = useRef(null);
  // The camera reports a code several times a second; handle one at a time.
  const handlingRef = useRef(false);

  const loadClasses = useCallback(async () => {
    const today = await getStudioToday();
    const current = await getCurrentPeriod(today.date);
    try {
      setTodaysClasses(
        current?.period && current.isRunning ? await getTodaysClasses(current.period.id, today) : []
      );
      setClassesError(false);
    } catch (err) {
      console.error("Error loading today's classes", err);
      setClassesError(true);
    }
  }, []);

  useEffect(() => {
    getAllLocations().then((locs) => setLocations(locs ?? []));
    loadClasses();
  }, [loadClasses]);

  useEffect(() => {
    // The remembered location may belong to another studio.
    if (locations.some((loc) => loc.id === selectedLocation?.id)) setLocationId(selectedLocation.id);
    else if (locations.length === 1) setLocationId(locations[0].id);
  }, [selectedLocation?.id, locations]);

  const loadPerson = useCallback(
    async (student) => {
      personRef.current = student.id;
      setPerson(student);
      setPersonStatus(null);
      setPersonError(null);
      setResult(null);
      setError(null);
      const status = await getPaidStatus(student.id);
      if (personRef.current !== student.id) return;
      if (status) setPersonStatus(status);
      else setPersonError(t("person.loadFailed"));
    },
    [t]
  );

  const closePerson = () => {
    personRef.current = null;
    setPerson(null);
    setPersonStatus(null);
    setPersonError(null);
  };

  // chosen: from CheckInActions; a class's own location wins.
  const checkInPerson = async (chosen) => {
    if (personSaving) return;
    setPersonSaving(true);
    setPersonError(null);
    const { data, error: checkinError } = await checkInStudent({
      studentId: person.id,
      classId: chosen.classId,
      locationId: chosen.locationId ?? locationId,
      time: chosen.time,
      cover: chosen.cover ?? null,
    });
    setPersonSaving(false);
    loadClasses();
    if (checkinError) {
      setPersonError(tBooking(checkinError));
      return;
    }
    setResult(data);
    closePerson();
  };

  useEffect(() => {
    try {
      setCameraOn(localStorage.getItem(CAMERA_KEY) === "on");
    } catch {}
    // Back from taking a payment (?student=…): pick up where they left off.
    const url = new URL(window.location.href);
    const studentId = url.searchParams.get("student");
    if (!studentId) return;
    url.searchParams.delete("student");
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
    getStudentById(studentId).then((student) => student && loadPerson(student));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleCamera = () => {
    const next = !cameraOn;
    setCameraOn(next);
    setCameraError(null);
    try {
      localStorage.setItem(CAMERA_KEY, next ? "on" : "off");
    } catch {}
  };

  const classesHere = todaysClasses.filter((c) => !locationId || c.locationId === locationId);

  useEffect(() => {
    // Counts are loaded again after each check-in: keep a class staff picked.
    setSlotId((prev) =>
      classesHere.some((c) => c.id === prev) ? prev : classHappeningNow(classesHere)?.id ?? NO_CLASS
    );
    // Re-pick when the location or the day's classes change, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationId, todaysClasses]);
  const slot = classesHere.find((c) => c.id === slotId) ?? null;

  const handleCode = useCallback(
    async (text) => {
      if (step !== "scanning" || handlingRef.current) return;
      const scanned = parseCheckinQr(text);
      if (!scanned) {
        setError(t("errors.notOurs"));
        return;
      }
      handlingRef.current = true;
      setError(null);
      setResult(null);
      setStep("looking");
      setCode(scanned);
      const { checkin: found, error: lookupError } = await lookupCheckin(scanned);
      if (lookupError) {
        setError(t(`errors.${lookupError}`));
        setStep("error");
        return;
      }
      setCheckin(found);
      setStep("confirm");
    },
    [step, t]
  );

  const handleCameraError = useCallback((err) => {
    console.error("Camera error", err);
    setCameraError(t("cameraError"));
  }, [t]);

  const confirm = async (chosen) => {
    setStep("saving");
    const { result: done, error: redeemError } = await redeemCheckin(code, {
      classId: chosen.classId,
      locationId: chosen.locationId ?? locationId,
      time: chosen.time,
    });
    loadClasses();
    if (redeemError) {
      setError(t(`errors.${redeemError}`));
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
    { value: NO_CLASS, label: t("noClass") },
    ...classesHere.map((c) => ({
      value: c.id,
      label: [
        formatTime(c.time),
        c.label,
        c.cancelled ? t("spot.cancelledShort") : c.capacity != null && `${c.taken} / ${c.capacity}`,
      ]
        .filter(Boolean)
        .join(" · "),
    })),
  ];

  // The scanned student's spots, as CheckInActions takes them.
  const scannedBookings = (checkin?.bookings ?? []).map((b) => ({
    id: b.id,
    status: "booked",
    classId: b.class_id,
    locationId: b.location_id,
    time: b.class_time,
    covered_by: b.covered_by,
    label: todaysClasses.find((c) => c.classId === b.class_id)?.label ?? t("class"),
  }));
  const usesScannedPass = !!checkin?.pass_name && !checkin.has_membership;

  return (
    <>
      <PageHeader title={t("title")} />
      {alert.text && (
        <Toast
          text={alert.text}
          severity={alert.severity}
          duration={5000}
          onExited={() => setAlert({ text: "", severity: "" })}
        />
      )}
      <div className="mx-auto grid max-w-5xl grid-cols-1 items-start gap-6 px-4 py-6 lg:grid-cols-2 lg:grid-rows-[auto_1fr]">
        <div className="space-y-4 lg:col-start-1">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {locations.length > 1 && (
              <Select
                label={t("location")}
                value={locationId}
                onChange={(id) => {
                  setLocationId(id);
                  setSelectedLocation(locations.find((loc) => loc.id === id) ?? null);
                }}
                options={locations.map((loc) => ({ value: loc.id, label: loc.name }))}
                placeholder={t("pickLocation")}
              />
            )}
            <Select label={t("class")} value={slotId} onChange={setSlotId} options={classOptions} />
          </div>
          {classesError && <Alert severity="error">{t("classesError")}</Alert>}
          <StudentSearch label={t("findStudent")} onSelect={loadPerson} />
        </div>

        {/* On phones the result sits between the search and the camera. */}
        <div className="space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {person && (
            <PersonCard
              student={person}
              status={personStatus}
              error={personError}
              saving={personSaving}
              slot={slot}
              onCheckIn={checkInPerson}
              onClose={closePerson}
              onRetry={() => loadPerson(person)}
            />
          )}

          {result && (
            <Alert severity="success">
              {t.rich(result.was_booked ? "doneBooked" : result.pass_name ? "done" : "donePlain", {
                name: result.student_name,
                remaining: result.remaining,
                total: result.total_entries,
                pass: result.pass_name,
                strong: (chunks) => <strong>{chunks}</strong>,
              })}
              {result.covered_by === "pay_at_studio" && (
                <>
                  {" "}
                  {t("donePays")}{" "}
                  <Link
                    href={paymentHref(result.student_id, { returnTo: "/dashboard/check-in" })}
                    className="font-semibold underline"
                  >
                    {t("person.recordPayment")}
                  </Link>
                </>
              )}
            </Alert>
          )}

          {error && (
            <div className="space-y-3">
              <Alert severity="error">{error}</Alert>
              {step === "error" && (
                <Button variant="outline" onClick={scanNext}>
                  {t("scanAnother")}
                </Button>
              )}
            </div>
          )}

          {step === "looking" && <p className="text-sm text-brand-dark/70">{t("looking")}</p>}

          {checkin && (step === "confirm" || step === "saving") && (
            <div className="space-y-4 rounded-xl border border-brand-dark/10 bg-white p-5">
              <div>
                <p className="text-lg font-semibold text-brand-dark">{checkin.student_name}</p>
                <p className="text-sm text-brand-dark/70">
                  {[
                    checkin.has_membership && t("person.activeMembership"),
                    checkin.pass_name,
                    checkin.pass_name && t("left", { remaining: checkin.remaining, total: checkin.total_entries }),
                    checkin.pass_name && checkin.expires_on && t("expires", { date: formatDate(checkin.expires_on) }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {usesScannedPass && scannedBookings.length === 0 && (
                <p className="text-sm text-brand-dark/70">
                  {checkin.remaining === 1 ? t("usesLast") : t("uses")}
                </p>
              )}
              {!checkin.pass_name && scannedBookings.length === 0 && slot?.capacity == null && (
                <p className="text-sm text-brand-dark/70">{t("spot.membershipOnly")}</p>
              )}
              <CheckInActions
                bookings={scannedBookings}
                slot={slot}
                hasPass={!!checkin.pass_name}
                hasMembership={checkin.has_membership}
                saving={step === "saving"}
                entryLabel={t("confirm", { name: checkin.student_name.split(" ")[0] })}
                onCheckIn={confirm}
              />
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={scanNext} disabled={step === "saving"}>
                  {tc("cancel")}
                </Button>
              </div>
            </div>
          )}

          {step === "scanning" && !person && !result && !error && (
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-brand-dark/20 p-5 text-sm text-brand-dark/70">
              <QrCode className="h-5 w-5 shrink-0" aria-hidden="true" />
              {cameraOn ? t("waiting") : t("start")}
            </div>
          )}
        </div>

        <div className="space-y-3 lg:col-start-1">
          <Button variant="outline" onClick={toggleCamera} aria-expanded={cameraOn}>
            <Camera className="mr-2 h-4 w-4" aria-hidden="true" />
            {cameraOn ? t("cameraClose") : t("cameraOpen")}
          </Button>
          {cameraOn && (
            <>
              <p className="text-sm text-brand-dark/70">
                {t.rich("intro", { strong: (chunks) => <strong>{chunks}</strong> })}
              </p>
              {cameraError ? (
                <Alert severity="error">{cameraError}</Alert>
              ) : (
                <QrCamera
                  active={step === "scanning" && !person}
                  onCode={handleCode}
                  onError={handleCameraError}
                />
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
