import type { Config } from "tailwindcss";

// Misma paleta "Beige champagne y blanco" del sitio público
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#FAF7F2", "bg-alt": "#EDE2D3", ink: "#54483E", "ink-soft": "#76675A",
        line: "#E2D3BF", gold: "#B99B7D", "gold-deep": "#806749", rose: "#D8C2A8",
      },
      fontFamily: {
        display: ["Cormorant Garamond", "Georgia", "serif"],
        body: ["Inter", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
      boxShadow: { card: "0 2px 20px rgba(84,72,62,0.06)" },
    },
  },
  plugins: [],
};
export default config;
