/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx}"],
  theme: {
    extend: {
      screens: {
        // Touch-first devices (phones, tablets): bigger tap targets via
        // `touch:` without changing the dense desktop layout.
        touch: { raw: "(pointer: coarse)" },
      },
      colors: {
        brand: {
          // RitmoPass "Pacífico" (2026-12-21, DESIGN.md): three colors.
          // Teal is the brand's own surface (public site sections, the
          // wordmark); coral is the action (buttons, focus, active state);
          // sand is the warm paper ground. `dark` is the ink, teal darkened
          // to near-black.
          teal: "#0E5B63",
          "teal-deep": "#0A464D",
          // Coral for large shapes and fills without text. With white text
          // or as small text use coral-deep (4.9:1 on white).
          coral: "#E8673F",
          "coral-deep": "#C24A26",
          "coral-deeper": "#A83E1F",
          dark: "#0B2A2F",
          sand: "#F5EEE4",
        },
        // Status colors: only for success / warning / danger feedback,
        // never decoration. Warm, slightly desaturated so they sit with the
        // brand palette; danger is a raspberry red so it never reads as
        // brand coral. DEFAULT is the ink (≥4.5:1 on white and on `soft`),
        // `soft` the tinted fill.
        success: { DEFAULT: "#1F7A4D", soft: "#E6F3EB" },
        warning: { DEFAULT: "#8F5300", soft: "#FCF0DC" },
        danger: { DEFAULT: "#A51D4A", soft: "#FBE8EE" },
        // Categorical colors for telling class types apart (ClassChips).
        // Soft fill + dark ink pairs at matched lightness; data only.
        category: {
          rose: { DEFAULT: "#8A1538", soft: "#FBE3EA" },
          plum: { DEFAULT: "#5B2A6B", soft: "#F0E4F4" },
          indigo: { DEFAULT: "#2F3A80", soft: "#E4E7F7" },
          teal: { DEFAULT: "#1D5E58", soft: "#DDF0EE" },
          olive: { DEFAULT: "#3E5E1E", soft: "#E7F0DD" },
          ochre: { DEFAULT: "#7A4E0B", soft: "#F8EDD7" },
          clay: { DEFAULT: "#8A3A1C", soft: "#F8E3D9" },
          slate: { DEFAULT: "#3D2F40", soft: "#EAE5EB" },
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)"],
        display: ["var(--font-sans)"],
      },
    },
  },
  plugins: [],
};
