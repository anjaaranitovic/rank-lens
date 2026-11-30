import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        paper: "#F6F5F1",
        card: "#FFFFFF",
        ink: "#16181D",
        muted: "#5B606B",
        line: "#E3E1DA",
        accent: "#1F5F4A",
        pass: "#1F6F50",
        warn: "#9A5B00",
        fail: "#B3261E",
      },
      keyframes: {
        rise: { "0%": { opacity: "0", transform: "translateY(10px)" }, "100%": { opacity: "1", transform: "none" } },
      },
      animation: { rise: "rise 0.5s ease-out both" },
    },
  },
  plugins: [],
};

export default config;
