import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        bg: "#f5f5f7",
        surface: "#ffffff",
        text: { DEFAULT: "#1d1d1f", secondary: "#6e6e73", tertiary: "#86868b" },
        border: { DEFAULT: "#e5e5ea", strong: "#d2d2d7" },
        primary: { DEFAULT: "#0071e3", hover: "#0077ed" },
        success: "#34c759",
        warning: "#ff9500",
        danger: "#ff3b30",
      },
    },
  },
  plugins: [],
};
export default config;