export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: "#090A0D",
        graphite: "#121419",
        gold: "#D8B26A",
        amber: "#F59E0B",
        orange: "#D96B27",
        molten: "#D96B27",
        critical: "#DC3545",
        ivory: "#F4EFE6",
        silver: "#9CA0A8",
        steel: "#9CA0A8",
        success: "#4ADE80",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["'Plus Jakarta Sans'", "Inter", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "monospace"],
      },
      borderRadius: {
        glass: "16px",
        control: "10px",
        pill: "999px",
      },
      boxShadow: {
        glow: "0 0 40px rgba(216,178,106,0.18)",
        "glow-amber": "0 0 30px rgba(245,158,11,0.22)",
        panel: "0 10px 40px rgba(0,0,0,0.45)",
      },
    },
  },
  plugins: [],
};
