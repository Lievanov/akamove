import { NextResponse } from "next/server";

// Wraps a scheduled route: the scheduler sends `Authorization: Bearer
// $CRON_SECRET` (vercel.json lists them; Vercel adds the header itself).
export const cronRoute = (label, job) =>
  async function GET(request) {
    const secret = process.env.CRON_SECRET;
    if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    try {
      const results = await job();
      console.log(`[${label}]`, JSON.stringify(results));
      return NextResponse.json(results);
    } catch (error) {
      console.error(`[${label}] failed`, error);
      return NextResponse.json({ error: "Job failed" }, { status: 500 });
    }
  };
