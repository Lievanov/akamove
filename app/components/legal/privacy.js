// Written from what the app actually does. Change it when the app
// changes (a new provider, a new kind of data).
export const PRIVACY_UPDATED = "2026-12-22";

export const privacy = {
  es: [
    {
      title: "Quién guarda qué",
      body: [
        "RitmoPass es un programa para administrar estudios de baile y movimiento. Cada estudio decide qué datos de sus estudiantes registra y para qué los usa; nosotros los guardamos por encargo del estudio.",
        "Si eres estudiante y quieres ver, corregir o borrar tus datos, habla primero con tu estudio. Si nos escribes a nosotros, le pasamos tu solicitud.",
      ],
    },
    {
      title: "Qué datos guardamos",
      body: [
        [
          "De quienes administran o trabajan en un estudio: nombre, correo, idioma y su papel en el estudio. Si entras con Google, recibimos de Google tu nombre, correo y foto.",
          "Del estudio: nombre, sedes, horarios, precios y su plan de RitmoPass.",
          "Para la factura electrónica del estudio: nombre o razón social, DUI o NIT, NRC, actividad económica, dirección y correo.",
          "De los estudiantes, lo que el estudio registre: nombre, correo, teléfono, fecha de nacimiento, clases, reservas, asistencia, pagos, pases, membresías y notas.",
        ],
        "No guardamos números de tarjeta. Los pagos con tarjeta se hacen en las páginas de Stripe, Wompi o N1co, y a nosotros solo nos llega si se pagó, cuánto y un número de referencia.",
      ],
    },
    {
      title: "Qué es público",
      body: [
        "El nombre de cada estudio, sus sedes y direcciones, y su horario (clases, días, horas, niveles, precios y eventos) son públicos: cualquiera puede verlos sin una cuenta. Los datos de los estudiantes no lo son.",
      ],
    },
    {
      title: "Para qué los usamos",
      body: [
        [
          "Para que el estudio funcione: inscripciones, reservas, asistencia, pagos y reportes.",
          "Para cobrar el plan del estudio y emitir su factura.",
          "Para enviar correos del servicio: confirmaciones, recibos y recordatorios de renovación.",
          "Para proteger las cuentas y resolver problemas.",
        ],
        "No vendemos datos ni los usamos para publicidad.",
      ],
    },
    {
      title: "Con quién los compartimos",
      body: [
        "Solo con los servicios que hacen funcionar RitmoPass, y solo lo que cada uno necesita:",
        [
          "Supabase: base de datos e inicio de sesión.",
          "Vercel: alojamiento del sitio.",
          "Google: inicio de sesión, si lo eliges.",
          "Stripe o Wompi: pagos del plan del estudio.",
          "Wompi o N1co: pagos de los estudiantes, en la cuenta del propio estudio.",
          "Resend: envío de correos.",
        ],
        "También podemos entregar datos si la ley nos obliga.",
      ],
    },
    {
      title: "Menores de edad",
      body: [
        "Muchos estudiantes son menores. El estudio es responsable de tener el permiso de su madre, padre o responsable para registrar sus datos.",
      ],
    },
    {
      title: "Cuánto tiempo los guardamos",
      body: [
        "Mientras el estudio tenga su cuenta. Si un estudio deja de pagar, sus datos se conservan para que pueda volver. Los registros de pagos se guardan el tiempo que pidan las leyes fiscales.",
        "Puedes pedir que borremos tu cuenta en la página “Eliminar una cuenta”.",
      ],
    },
    {
      title: "Cookies",
      body: [
        "Usamos solo lo necesario para mantener tu sesión y recordar tu idioma. No usamos cookies de publicidad.",
      ],
    },
    {
      title: "Cambios",
      body: ["Si cambiamos algo importante, avisaremos a los administradores de los estudios antes de que aplique."],
    },
  ],
  en: [
    {
      title: "Who keeps what",
      body: [
        "RitmoPass is software for running dance and movement studios. Each studio decides which student data it records and what it uses it for; we store it on the studio's behalf.",
        "If you're a student and want to see, correct or delete your data, talk to your studio first. If you write to us, we pass your request on to them.",
      ],
    },
    {
      title: "What we store",
      body: [
        [
          "About people who run or work at a studio: name, email, language and their role. If you sign in with Google, we receive your name, email and photo from Google.",
          "About the studio: name, locations, schedules, prices and its RitmoPass plan.",
          "For a studio's electronic invoice in El Salvador: name or registered business name, DUI or NIT, NRC, business activity, address and email.",
          "About students, whatever the studio records: name, email, phone, date of birth, classes, bookings, attendance, payments, passes, memberships and notes.",
        ],
        "We don't store card numbers. Card payments happen on Stripe's, Wompi's or N1co's own pages, and all we receive is whether it was paid, how much, and a reference number.",
      ],
    },
    {
      title: "What is public",
      body: [
        "Each studio's name, locations and addresses, and schedule (classes, days, times, levels, prices and events) are public: anyone can see them without an account. Student data is not.",
      ],
    },
    {
      title: "What we use it for",
      body: [
        [
          "To run the studio: enrollments, bookings, attendance, payments and reports.",
          "To charge for the studio's plan and issue its invoice.",
          "To send service emails: confirmations, receipts and renewal reminders.",
          "To protect accounts and fix problems.",
        ],
        "We don't sell data or use it for advertising.",
      ],
    },
    {
      title: "Who we share it with",
      body: [
        "Only the services that make RitmoPass work, and only what each one needs:",
        [
          "Supabase: database and sign-in.",
          "Vercel: website hosting.",
          "Google: sign-in, if you choose it.",
          "Stripe or Wompi: payments for the studio's plan.",
          "Wompi or N1co: students' payments, in the studio's own account.",
          "Resend: sending email.",
        ],
        "We may also hand over data when the law requires it.",
      ],
    },
    {
      title: "Children",
      body: [
        "Many students are minors. The studio is responsible for having their parent's or guardian's permission to record their data.",
      ],
    },
    {
      title: "How long we keep it",
      body: [
        "For as long as the studio has an account. If a studio stops paying, its data is kept so it can come back. Payment records are kept for as long as tax law requires.",
        "You can ask us to delete your account on the “Delete an account” page.",
      ],
    },
    {
      title: "Cookies",
      body: ["We only use what's needed to keep you signed in and remember your language. We don't use advertising cookies."],
    },
    {
      title: "Changes",
      body: ["If we change something important, we'll tell studio admins before it applies."],
    },
  ],
};
