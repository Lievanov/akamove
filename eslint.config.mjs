import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  ...nextVitals,
  {
    rules: {
      // New with Next 16 (React Compiler rules). About 75 places predate them; most are the
      // load-data-in-an-effect pattern that backlog 009 rewrites. Fix them there, then remove this.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
    },
  },
  globalIgnores([".next*/**", ".claude/**", "mobile/**", "poc/**", "playwright-report/**", "test-results/**"]),
]);
