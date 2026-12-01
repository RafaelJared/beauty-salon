import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg:       "#FAF7F2",
        "bg-alt": "#EDE2D3",
        ink:      "#54483E",
        "ink-soft": "#76675A",
        line:     "#E2D3BF",
        gold:     "#B99B7D",
        "gold-deep": "#806749",
        rose:     "#D8C2A8",
        white:    "#FFFFFF",
      },
      fontFamily: {
        display: ["var(--font-cormorant)", "Georgia", "serif"],
        body:    ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "gradient-soft":
          "linear-gradient(135deg, #FAF7F2 0%, #EDE2D3 50%, #FAF7F2 100%)",
        "gradient-hero":
          "linear-gradient(180deg, rgba(237,226,211,0.9) 0%, rgba(250,247,242,0.95) 100%)",
      },
      animation: {
        "fade-up":    "fadeUp 0.7s ease forwards",
        "fade-in":    "fadeIn 0.5s ease forwards",
        "float":      "float 6s ease-in-out infinite",
        "shimmer":    "shimmer 2s linear infinite",
        "scale-in":   "scaleIn 0.5s ease forwards",
        "slide-right":"slideRight 0.6s ease forwards",
        "pulse-dot":  "pulseDot 2.4s infinite",
      },
      keyframes: {
        fadeUp: {
          "0%":   { opacity: "0", transform: "translateY(30px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        fadeIn: {
          "0%":   { opacity: "0" },
          "100%": { opacity: "1" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%":      { transform: "translateY(-12px)" },
        },
        shimmer: {
          "0%":   { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        scaleIn: {
          "0%":   { opacity: "0", transform: "scale(0.9)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        slideRight: {
          "0%":   { opacity: "0", transform: "translateX(-30px)" },
          "100%": { opacity: "1", transform: "translateX(0)" },
        },
        pulseDot: {
          "50%": { boxShadow: "0 0 0 8px rgba(76,175,125,0)" },
        },
      },
      boxShadow: {
        soft:   "0 4px 30px rgba(84, 72, 62, 0.08)",
        medium: "0 8px 40px rgba(84, 72, 62, 0.15)",
        strong: "0 20px 60px -20px rgba(84,72,62,.28)",
        card:   "0 2px 20px rgba(0, 0, 0, 0.06)",
        glow:   "0 0 40px rgba(185, 155, 125, 0.35)",
      },
      borderRadius: {
        DEFAULT: "18px",
        "4xl": "2rem",
        "5xl": "2.5rem",
      },
    },
  },
  plugins: [],
};
export default config;
