export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: "#070A09",
        graphite: "#0F1513",
        forest: "#0D2A22",
        emerald: "#34D399",
        "emerald-deep": "#0F5C45",
        gold: "#D9B878",
        champagne: "#E9D3A3",
        amber: "#F2A93B",
        orange: "#D96B45",
        molten: "#D96B45",
        critical: "#E0525C",
        ivory: "#F5F2EA",
        silver: "#A2AAA6",
        steel: "#A2AAA6",
        success: "#4ADE9B",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["'Plus Jakarta Sans'", "Inter", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "monospace"],
      },
      borderRadius: {
        glass: "14px",
        control: "8px",
        pill: "999px",
      },
      boxShadow: {
        glow: "0 0 40px rgba(52,211,153,0.16)",
        "glow-amber": "0 0 30px rgba(242,169,59,0.2)",
        panel: "0 14px 44px rgba(0,0,0,0.5)",
      },
    },
  },
  plugins: [],
};
