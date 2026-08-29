import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        base: "#EDF1EF",
        surface: "#FFFFFF",
        ink: "#121A1C",
        subtle: "#5B6B6E",
        line: "#D7E0DD",
        rail: {
          enough: "#2F7D5A",
          low: "#C88A11",
          restock: "#C0392B",
        },
        action: {
          DEFAULT: "#1F5F8B",
          hover: "#184A6E",
        },
      },
      fontFamily: {
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
