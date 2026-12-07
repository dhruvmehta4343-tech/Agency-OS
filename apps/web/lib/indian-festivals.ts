export type FestivalCategory = "national" | "festival" | "wellness";

export interface CalendarFestival {
  date: string; // YYYY-MM-DD
  name: string;
  category: FestivalCategory;
}

export const FESTIVAL_CATEGORY_STYLES: Record<FestivalCategory, string> = {
  national: "bg-sky-50 text-sky-800 border-sky-200",
  festival: "bg-amber-50 text-amber-800 border-amber-200",
  wellness: "bg-emerald-50 text-emerald-800 border-emerald-200",
};

// Major Indian national holidays, cultural festivals, and nutrition/wellness days (2026–2027)
export const INDIAN_FESTIVALS: CalendarFestival[] = [
  // 2026
  { date: "2026-01-01", name: "New Year's Day", category: "national" },
  { date: "2026-01-13", name: "Lohri", category: "festival" },
  { date: "2026-01-14", name: "Makar Sankranti / Pongal", category: "festival" },
  { date: "2026-01-23", name: "Basant Panchami", category: "festival" },
  { date: "2026-01-26", name: "Republic Day", category: "national" },
  { date: "2026-02-15", name: "Maha Shivaratri", category: "festival" },
  { date: "2026-03-03", name: "Holika Dahan", category: "festival" },
  { date: "2026-03-04", name: "Holi", category: "festival" },
  { date: "2026-03-19", name: "Ugadi / Gudi Padwa", category: "festival" },
  { date: "2026-03-21", name: "Eid-ul-Fitr", category: "festival" },
  { date: "2026-03-26", name: "Ram Navami", category: "festival" },
  { date: "2026-04-03", name: "Good Friday", category: "national" },
  { date: "2026-04-07", name: "World Health Day", category: "wellness" },
  { date: "2026-04-14", name: "Baisakhi / Ambedkar Jayanti", category: "festival" },
  { date: "2026-04-19", name: "Akshaya Tritiya", category: "festival" },
  { date: "2026-05-01", name: "Buddha Purnima", category: "festival" },
  { date: "2026-05-10", name: "Mother's Day", category: "wellness" },
  { date: "2026-05-27", name: "Eid-ul-Adha", category: "festival" },
  { date: "2026-06-21", name: "International Yoga Day", category: "wellness" },
  { date: "2026-07-16", name: "Rath Yatra", category: "festival" },
  { date: "2026-08-15", name: "Independence Day", category: "national" },
  { date: "2026-08-26", name: "Onam", category: "festival" },
  { date: "2026-08-28", name: "Raksha Bandhan", category: "festival" },
  { date: "2026-09-01", name: "National Nutrition Week Starts", category: "wellness" },
  { date: "2026-09-04", name: "Janmashtami", category: "festival" },
  { date: "2026-09-14", name: "Ganesh Chaturthi", category: "festival" },
  { date: "2026-10-02", name: "Gandhi Jayanti", category: "national" },
  { date: "2026-10-11", name: "Navratri Begins", category: "festival" },
  { date: "2026-10-16", name: "World Food Day", category: "wellness" },
  { date: "2026-10-20", name: "Dussehra", category: "festival" },
  { date: "2026-10-29", name: "Karwa Chauth", category: "festival" },
  { date: "2026-11-06", name: "Dhanteras", category: "festival" },
  { date: "2026-11-08", name: "Diwali", category: "festival" },
  { date: "2026-11-10", name: "Bhai Dooj", category: "festival" },
  { date: "2026-11-14", name: "Children's Day", category: "wellness" },
  { date: "2026-11-15", name: "Chhath Puja", category: "festival" },
  { date: "2026-11-24", name: "Guru Nanak Jayanti", category: "festival" },
  { date: "2026-12-25", name: "Christmas", category: "national" },
  { date: "2026-12-31", name: "New Year's Eve", category: "national" },

  // 2027
  { date: "2027-01-01", name: "New Year's Day", category: "national" },
  { date: "2027-01-13", name: "Lohri", category: "festival" },
  { date: "2027-01-14", name: "Makar Sankranti / Pongal", category: "festival" },
  { date: "2027-01-26", name: "Republic Day", category: "national" },
  { date: "2027-03-06", name: "Maha Shivaratri", category: "festival" },
  { date: "2027-03-22", name: "Holi", category: "festival" },
  { date: "2027-04-07", name: "World Health Day", category: "wellness" },
  { date: "2027-04-14", name: "Baisakhi / Ambedkar Jayanti", category: "festival" },
  { date: "2027-05-09", name: "Mother's Day", category: "wellness" },
  { date: "2027-06-21", name: "International Yoga Day", category: "wellness" },
  { date: "2027-08-15", name: "Independence Day", category: "national" },
  { date: "2027-08-17", name: "Raksha Bandhan", category: "festival" },
  { date: "2027-08-25", name: "Janmashtami", category: "festival" },
  { date: "2027-09-01", name: "National Nutrition Week Starts", category: "wellness" },
  { date: "2027-09-04", name: "Ganesh Chaturthi", category: "festival" },
  { date: "2027-10-02", name: "Gandhi Jayanti", category: "national" },
  { date: "2027-10-09", name: "Dussehra", category: "festival" },
  { date: "2027-10-16", name: "World Food Day", category: "wellness" },
  { date: "2027-10-29", name: "Diwali", category: "festival" },
  { date: "2027-11-14", name: "Children's Day", category: "wellness" },
  { date: "2027-12-25", name: "Christmas", category: "national" },
];

const FESTIVAL_MAP = new Map<string, CalendarFestival[]>();
for (const festival of INDIAN_FESTIVALS) {
  const list = FESTIVAL_MAP.get(festival.date) ?? [];
  list.push(festival);
  FESTIVAL_MAP.set(festival.date, list);
}

export function getFestivalsForDate(dateStr: string): CalendarFestival[] {
  return FESTIVAL_MAP.get(dateStr) ?? [];
}

export function getFestivalsForMonth(
  year: number,
  monthIndex: number,
): CalendarFestival[] {
  const prefix = `${year}-${String(monthIndex + 1).padStart(2, "0")}-`;
  return INDIAN_FESTIVALS.filter((f) => f.date.startsWith(prefix));
}
