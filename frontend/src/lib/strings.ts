// Single source of truth for alert copy in English and Tamil.
export const ALERTS = {
  helmetMissing: { en: "Helmet missing", ta: "தலைக்கவசம் இல்லை" },
  vestMissing: { en: "Safety vest missing", ta: "பாதுகாப்பு மேலாடை இல்லை" },
  zoneEntry: { en: "Restricted zone entry", ta: "தடைசெய்யப்பட்ட பகுதி நுழைவு" },
  proximity: { en: "Workers too close", ta: "தொழிலாளர்கள் மிக அருகில்" },
  fallSuspected: { en: "Possible fall — needs review", ta: "சாத்தியமான விழுச்சிக்கல் — மதிப்பாய்வு தேவை" },
  ppeUnavailable: { en: "PPE detection unavailable", ta: "PPE கண்டறிதல் கிடைக்கவில்லை" },
} as const;

export type AlertKey = keyof typeof ALERTS;

export function alertText(key: AlertKey, lang: "en" | "ta" = "en"): string {
  return ALERTS[key][lang];
}
