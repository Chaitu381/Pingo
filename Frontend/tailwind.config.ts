import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#F4F7FA",
        surface: "#FFFFFF",
        foreground: "#172033",
        primary: {
          navy: "#16324F",
          blue: "#2563EB",
          hover: "#1D4ED8",
        },
        secondary: "#EAF2FF",
        muted: {
          DEFAULT: "#EEF2F6",
          foreground: "#667085",
        },
        border: "#D8E0E8",
        input: "#CBD5E1",
        success: {
          DEFAULT: "#2E7D5B",
          background: "#E8F5EE",
        },
        warning: {
          DEFAULT: "#B7791F",
          background: "#FFF5DD",
        },
        destructive: {
          DEFAULT: "#B42318",
          background: "#FDECEC",
        },
      },
      borderRadius: {
        panel: "1rem",
        button: "0.625rem",
      },
      boxShadow: {
        panel: "0 8px 24px rgba(23, 32, 51, 0.08)",
      },
      fontFamily: {
        sans: ["Inter", "Manrope", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      maxWidth: {
        page: "1440px",
      },
    },
  },
  plugins: [],
} satisfies Config;
