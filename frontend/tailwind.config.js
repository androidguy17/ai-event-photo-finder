/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        serif: ['"Fraunces"', "Georgia", "serif"],
      },
      colors: {
        paper: "#FAF9F7",
        surface: "#FFFFFF",
        stoneborder: "#E6E2DA",
        ink: "#18181B",
        muted: "#6B6760",
        accent: {
          DEFAULT: "#0F766E",
          hover: "#0D5F59",
          soft: "#EBF5F3",
        },
        warm: "#B45309",
      },
      boxShadow: {
        card: "0 1px 2px rgba(24, 24, 27, 0.04), 0 8px 24px -12px rgba(24, 24, 27, 0.08)",
        modal: "0 24px 60px -12px rgba(24, 24, 27, 0.25)",
      },
    },
  },
  plugins: [],
};
