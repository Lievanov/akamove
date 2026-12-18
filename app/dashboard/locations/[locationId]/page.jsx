"use client";
import { useTranslations } from "next-intl";
import { useRouter, useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getLocationById, updateLocation } from "@/api/location/location";
import LocationForm from "@/app/components/form/LocationForm";
import { Toast } from "@/app/components/ui/Toast";
import { PageHeader } from "@/app/components/ui/PageHeader";
import Loading from "@/app/components/Loading";

function UpdateLocation() {
  const router = useRouter();
  const t = useTranslations("locations");
  const { locationId } = useParams();
  const [alert, setAlert] = useState({ text: "", severity: "" });
  const [location, setLocation] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLocation = async () => {
      setLocation(await getLocationById(locationId));
      setLoading(false);
    };
    fetchLocation();
  }, []);

  const onSubmit = async (data) => {
    const success = await updateLocation({ id: locationId, ...data });
    if (success) {
      router.push(
        `/dashboard/locations?text=${encodeURIComponent(t("flash.updated"))}&severity=success`
      );
    } else {
      setAlert({
        text: t("flash.updateFailed"),
        severity: "error",
      });
    }
  };

  if (loading) return <Loading variant="form-page" />;

  return (
    <>
      {alert.text && (
        <Toast
          text={alert.text}
          severity={alert.severity}
          duration={5000}
          onExited={() => setAlert({ text: "", severity: "" })}
        />
      )}
      <PageHeader
        title={t("edit")}
        breadcrumbs={[{ label: t("title"), href: "/dashboard/locations" }]}
      />
      <LocationForm onSubmit={onSubmit} location={location} />
    </>
  );
}

export default UpdateLocation;
