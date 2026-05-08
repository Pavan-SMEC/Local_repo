/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0B0F19",
        surface: "#11162A",
        surface2: "#161C33",
        border: "rgba(255,255,255,0.08)",
        fg: "#E6E9F2",
        muted: "#8A93A6",
        violet: "#7C3AED",
        cyan: "#06B6D4",
        success: "#10B981",
        warning: "#F59E0B",
        danger: "#F43F5E",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Space Grotesk", "Inter", "sans-serif"],
      },
      borderRadius: {
        "2xl": "1rem",
        "3xl": "1.5rem",
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(255,255,255,0.06), 0 30px 80px -30px rgba(124,58,237,0.35)",
        card: "0 1px 0 0 rgba(255,255,255,0.05) inset, 0 20px 60px -20px rgba(0,0,0,0.6)",
      },
      backgroundImage: {
        "grad-primary":
          "linear-gradient(135deg, #7C3AED 0%, #06B6D4 100%)",
        "grad-soft":
          "linear-gradient(135deg, rgba(124,58,237,0.18) 0%, rgba(6,182,212,0.18) 100%)",
        "mesh":
          "radial-gradient(60rem 40rem at 10% -10%, rgba(124,58,237,0.25), transparent 60%), radial-gradient(50rem 35rem at 110% 10%, rgba(6,182,212,0.22), transparent 60%), radial-gradient(40rem 30rem at 50% 120%, rgba(244,63,94,0.15), transparent 60%)",
      },
      gridTemplateColumns: {
        "24": "repeat(24, minmax(0, 1fr))",
      },
      keyframes: {
        floaty: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        floaty: "floaty 6s ease-in-out infinite",
        shimmer: "shimmer 2.5s linear infinite",
      },
    },
  },
  plugins: [],
};
