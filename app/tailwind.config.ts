import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        "flare-orange": "#e8491d",
        "flare-secondary": "#ff6b35",
        "card-bg": "rgba(255,255,255,0.04)",
        "card-border": "rgba(255,255,255,0.08)",
        "flare-text": "#f1f5f9",
        "flare-muted": "#64748b",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      animation: {
        "dice-roll": "diceRoll 1.5s cubic-bezier(0.36, 0.07, 0.19, 0.97) both",
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "glow-pulse": "glowPulse 2s ease-in-out infinite",
        "fade-in-up": "fadeInUp 0.4s ease-out forwards",
        "bounce-in": "bounceIn 0.5s cubic-bezier(0.36, 0.07, 0.19, 0.97) forwards",
      },
      keyframes: {
        diceRoll: {
          "0%": { transform: "rotateX(0deg) rotateY(0deg) rotateZ(0deg)" },
          "20%": { transform: "rotateX(180deg) rotateY(90deg) rotateZ(45deg)" },
          "40%": { transform: "rotateX(360deg) rotateY(270deg) rotateZ(90deg)" },
          "60%": { transform: "rotateX(540deg) rotateY(180deg) rotateZ(180deg)" },
          "80%": { transform: "rotateX(620deg) rotateY(320deg) rotateZ(260deg)" },
          "100%": { transform: "rotateX(720deg) rotateY(360deg) rotateZ(360deg)" },
        },
        glowPulse: {
          "0%, 100%": { boxShadow: "0 0 20px rgba(232, 73, 29, 0.3)" },
          "50%": { boxShadow: "0 0 40px rgba(232, 73, 29, 0.7)" },
        },
        fadeInUp: {
          "0%": { opacity: "0", transform: "translateY(16px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        bounceIn: {
          "0%": { transform: "scale(0.8)", opacity: "0" },
          "60%": { transform: "scale(1.05)", opacity: "1" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "flare-gradient": "linear-gradient(135deg, #e8491d 0%, #ff6b35 100%)",
      },
    },
  },
  plugins: [],
};

export default config;
