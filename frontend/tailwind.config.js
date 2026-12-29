import animate from "tailwindcss-animate";

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          "-apple-system",
          "BlinkMacSystemFont",
          '"SF Pro Text"',
          '"Segoe UI"',
          "system-ui",
          "sans-serif",
        ],
        display: [
          '"Space Grotesk"',
          '"Plus Jakarta Sans"',
          "-apple-system",
          "BlinkMacSystemFont",
          "sans-serif",
        ],
        serif: [
          '"Space Grotesk"',
          '"Plus Jakarta Sans"',
          "-apple-system",
          "BlinkMacSystemFont",
          "sans-serif",
        ],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          hover: "hsl(var(--primary-hover))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
          soft: "hsl(var(--destructive-soft))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          soft: "hsl(var(--warning-soft))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        // Soft Neo-Brutalism / Pastel Tactile Bento tokens (BITSoM Room Clean inspired)
        paper: "hsl(var(--background))",
        cream: "#FAF8F3",
        surface: "hsl(var(--card))",
        stoneborder: "#18181B",
        ink: "hsl(var(--foreground))",
        muted: {
          DEFAULT: "hsl(var(--muted-foreground))",
          surface: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        butter: {
          DEFAULT: "#FCE38A",
          hover: "#FAD65A",
        },
        lavender: {
          DEFAULT: "#E5DEFF",
          strong: "#C4B5FD",
        },
        mint: {
          DEFAULT: "#C7F9DF",
          strong: "#34D399",
          ink: "#047857",
        },
        peach: {
          DEFAULT: "#FFD8B1",
          strong: "#F57E10",
        },
        accent: {
          DEFAULT: "#6D28D9",
          hover: "#5B21B6",
          soft: "#E5DEFF",
          foreground: "#18181B",
        },
        warm: {
          DEFAULT: "#92400E",
          soft: "#FEF3C7",
          border: "#18181B",
        },
        danger: {
          DEFAULT: "#B91C1C",
          soft: "#FEE2E2",
          border: "#18181B",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 4px)",
        sm: "calc(var(--radius) - 8px)",
      },
      boxShadow: {
        "brutal-xs": "1.5px 1.5px 0 #18181B",
        "brutal-sm": "2px 2px 0 #18181B",
        brutal: "3px 3px 0 #18181B",
        "brutal-lg": "4px 4px 0 #18181B",
        "brutal-modal": "5px 5px 0 #18181B",
        "brutal-press": "1px 1px 0 #18181B",
        card: "3px 3px 0 #18181B",
        "card-hover": "4px 4px 0 #18181B",
        modal: "5px 5px 0 #18181B",
        sheet: "0 -4px 0 #18181B",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "collapsible-down": {
          from: { height: "0", opacity: "0" },
          to: { height: "var(--radix-collapsible-content-height)", opacity: "1" },
        },
        "collapsible-up": {
          from: { height: "var(--radix-collapsible-content-height)", opacity: "1" },
          to: { height: "0", opacity: "0" },
        },
        stripeMove: {
          "0%": { backgroundPosition: "0 0" },
          "100%": { backgroundPosition: "32px 0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "collapsible-down": "collapsible-down 0.22s ease-out",
        "collapsible-up": "collapsible-up 0.18s ease-out",
        stripes: "stripeMove 0.8s linear infinite",
      },
    },
  },
  plugins: [animate],
};
