import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          '"Segoe UI"',
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
        mono: [
          '"JetBrains Mono"',
          '"Cascadia Mono"',
          "Consolas",
          "ui-monospace",
          "monospace",
        ],
      },
      colors: {
        midnight: {
          950: "#060913",
          900: "#0B1120",
          850: "#0F172A",
          800: "#131C31",
          700: "#1E293B",
        },
      },
      boxShadow: {
        glow: "0 0 24px -6px rgba(59, 130, 246, 0.28)",
        "glow-emerald": "0 0 24px -6px rgba(16, 185, 129, 0.28)",
      },
    },
  },
  plugins: [],
};

export default config;

