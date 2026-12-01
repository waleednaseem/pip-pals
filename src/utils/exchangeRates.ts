const RATES_KEY = "fx-daily-usd-rates";

export const FALLBACK_USD_RATES: Record<string, number> = {
  USD: 1,
  CAD: 1.35,
  PKR: 278,
  AED: 3.67,
  SAR: 3.75,
  EUR: 0.92,
  GBP: 0.79,
  INR: 83,
};

export interface DailyRates {
  date: string;
  rates: Record<string, number>;
}

const todayKey = () => new Date().toISOString().slice(0, 10);

export const readDailyRates = (): DailyRates => {
  if (typeof window === "undefined") {
    return { date: "", rates: { ...FALLBACK_USD_RATES } };
  }
  try {
    const raw = localStorage.getItem(RATES_KEY);
    if (!raw) return { date: "", rates: { ...FALLBACK_USD_RATES } };
    const parsed = JSON.parse(raw) as DailyRates;
    if (!parsed?.rates) return { date: "", rates: { ...FALLBACK_USD_RATES } };
    return {
      date: parsed.date || "",
      rates: { ...FALLBACK_USD_RATES, ...parsed.rates, USD: 1 },
    };
  } catch {
    return { date: "", rates: { ...FALLBACK_USD_RATES } };
  }
};

export const refreshDailyRates = async (force = false): Promise<DailyRates> => {
  const current = readDailyRates();
  const today = todayKey();
  if (!force && current.date === today && current.rates.CAD && current.rates.PKR && current.rates.AED) {
    return current;
  }
  try {
    const response = await fetch("https://api.exchangerate-api.com/v4/latest/USD");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const next: DailyRates = {
      date: today,
      rates: { ...FALLBACK_USD_RATES, ...(data.rates || {}), USD: 1 },
    };
    if (typeof window !== "undefined") {
      localStorage.setItem(RATES_KEY, JSON.stringify(next));
    }
    return next;
  } catch (error) {
    console.error("Daily exchange rates failed:", error);
    return current;
  }
};

export const convertCurrency = (amount: number, from: string, to: string) => {
  if (!amount) return 0;
  const { rates } = readDailyRates();
  const src = rates[from.toUpperCase()] || 1;
  const dst = rates[to.toUpperCase()] || 1;
  return (amount / src) * dst;
};
