import { betterAuth } from "better-auth";
import { PostgresDialect } from "kysely";
import pg from "pg";
import nodemailer from "nodemailer";
import { options } from "./auth-options.js";

const pool = new pg.Pool({ connectionString: process.env.LOGIN_URL, max: 2 });
const mailer = nodemailer.createTransport({ host: "127.0.0.1", port: Number(process.env.SMTP_PORT), secure: false });

// Spanish unless the person chose English, as today.
const TEXT = {
  es: { verify: "Confirma tu correo", reset: "Cambia tu contraseña" },
  en: { verify: "Confirm your email", reset: "Reset your password" },
};
const send = (kind) => ({ user, url }) =>
  mailer.sendMail({ from: "RitmoPass <hola@ritmopass.test>", to: user.email, subject: TEXT[user.locale === "en" ? "en" : "es"][kind], text: url });

export const auth = betterAuth({
  ...options,
  database: { dialect: new PostgresDialect({ pool }), type: "postgres", schemaName: "login" },
  emailAndPassword: { enabled: true, requireEmailVerification: true, revokeSessionsOnPasswordReset: true, sendResetPassword: send("reset") },
  emailVerification: { sendOnSignUp: true, sendVerificationEmail: send("verify") },
  socialProviders: { google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET, prompt: "select_account" } },
});
