import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { authFile } from "./fixtures.mjs";
import { adminClient, clientAs, makeStudent, makeUser, writeQrVideo } from "./helpers.mjs";

// The whole QR check-in loop (migration 026): a code issued for a student
// is shown to the dashboard's Check-in page through Chromium's fake
// camera, and staff confirm the punch. Its own file because the camera
// flags are browser launch options.
const FAKE_CAMERA = fileURLToPath(new URL("../test-results/fake-camera-checkin.y4m", import.meta.url));

test.use({
  storageState: authFile("proStaff"),
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-video-capture=${FAKE_CAMERA}`,
    ],
  },
});

// Runs before the browser starts, so the camera file exists when it opens.
test.beforeAll(async () => {
  const { data: studio } = await adminClient().from("tenant").select("id").eq("name", "Test Pro Studio").single();
  const user = await makeUser("camera-student");
  const studentId = await makeStudent(studio.id, user.email, "Rae");
  await adminClient().from("punch_pass").insert({
    tenant_id: studio.id, student_id: studentId, name: "Camera pass", total_entries: 5, price: 75,
  });
  const student = await clientAs(user.email);
  await student.rpc("link_student_account");
  const { data, error } = await student.rpc("issue_punch_checkin", { p_studio_id: studio.id });
  if (error) throw error;
  await mkdir(dirname(FAKE_CAMERA), { recursive: true });
  await writeQrVideo(FAKE_CAMERA, `ritmopass-checkin:${data[0].token}`);
});

test("staff scan the student's QR and check them in", async ({ page }) => {
  await page.goto("/dashboard/check-in");
  await page.getByRole("button", { name: "Scan QR code" }).click();
  await expect(page.getByText("Rae Student")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Camera pass · 5 of 5 left")).toBeVisible();
  await page.getByRole("button", { name: "Check in Rae" }).click();
  await expect(page.getByText(/is checked in — 4 of 5 classes left on Camera pass/)).toBeVisible();
});
