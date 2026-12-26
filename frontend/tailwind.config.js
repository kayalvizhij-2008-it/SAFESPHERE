export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: "#101113",
        graphite: "#202226",
        amber: "#FFB547",
        molten: "#F47738",
        gold: "#D9B36C",
        ivory: "#F4F0E8",
        steel: "#92979D",
        critical: "#E84C3D",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["'Space Grotesk'", "Inter", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "monospace"],
      },
      boxShadow: {
        glow: "0 0 40px rgba(255,181,71,0.18)",
        panel: "0 10px 40px rgba(0,0,0,0.45)",
      },
    },
  },
  plugins: [],
};
