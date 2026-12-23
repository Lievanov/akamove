"use client";
import { useEffect, useState } from "react";
import moment from "moment";
import { getTimezone } from "@/api/settings/settings";
import { getTodayInTimezone } from "./utils";

// Today (YYYY-MM-DD) in the studio's timezone; the browser's until the
// setting loads.
export function useStudioToday() {
  const [today, setToday] = useState(() => moment().format("YYYY-MM-DD"));
  useEffect(() => {
    getTimezone().then((timezone) => setToday(getTodayInTimezone(timezone)));
  }, []);
  return today;
}
