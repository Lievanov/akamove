"use client";
import { useTranslations } from "next-intl";
import { Combobox } from "@/app/components/ui/Combobox";
import TextInput from "@/app/components/ui/TextInput";

const EventPaymentFields = ({
  control,
  errors,
  events,
  isEventPayment,
  onSelectEvent,
  renderPaymentAmountField,
}) => {
  const t = useTranslations("paymentForm");
  return (
    <>
      {isEventPayment && (
        <div className="space-y-4">
          <Combobox
            label={t("event")}
            property="event_id"
            errors={errors}
            control={control}
            rules={{
              validate: (value) =>
                !isEventPayment || value ? true : t("eventRequired"),
            }}
            options={events}
            getOptionLabel={(option) => option?.event_name || ""}
            getOptionValue={(option) => option?.id ?? option}
            placeholder={events.length ? t("eventPlaceholder") : t("noEvents")}
            onSelectOption={onSelectEvent}
          />
          <TextInput
            label={t("clientName")}
            property="client_name"
            errors={errors}
            control={control}
            rules={{
              validate: (value) =>
                !isEventPayment || (value && value.trim() !== "")
                  ? true
                  : t("clientNameRequired"),
            }}
            placeholder={t("clientNamePlaceholder")}
          />
          {renderPaymentAmountField()}
        </div>
      )}
    </>
  );
};

export default EventPaymentFields;
