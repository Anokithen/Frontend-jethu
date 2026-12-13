export const seasonalEffectOptions = {
  off: "Off",
  auto: "Automatic by season",
  spring: "Spring · petals",
  summer: "Summer · sun glints",
  autumn: "Autumn · falling leaves",
  winter: "Winter · snowfall",
} as const;

export type SeasonalEffectMode = keyof typeof seasonalEffectOptions;
export type Season = Exclude<SeasonalEffectMode, "off" | "auto">;

export function isSeasonalEffectMode(value: unknown): value is SeasonalEffectMode {
  return typeof value === "string" && Object.hasOwn(seasonalEffectOptions, value);
}

const sriLankaMonth = new Intl.DateTimeFormat("en", { timeZone: "Asia/Colombo", month: "numeric" });
const calendarSeasons = ["winter", "spring", "summer", "autumn"] as const;

export function calendarSeason(date: Date): Season {
  const month = Number(sriLankaMonth.format(date));
  return calendarSeasons[Math.floor((month % 12) / 3)];
}
