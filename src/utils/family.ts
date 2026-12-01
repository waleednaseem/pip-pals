import {
  FamilyData, GroupExpensesData, ExpenseGroup, GroupExpense, GroupSettlement,
  RatesCatalog, RateCategory, AppNotification, ExpenseEntry, Wife, Child,
} from "@/types/family";
import { convertCurrency } from "@/utils/exchangeRates";

const FAMILY_KEY = "family-data";
const GROUP_KEY = "group-expenses-data";
const RATES_KEY = "family-rates-catalog";
const NOTIF_KEY = "app-notifications";

const emptyFamily: FamilyData = {
  wives: [],
  children: [],
  parents: [],
  siblings: [],
  household: [],
  events: [],
  loans: [],
  zakat: [],
  subscriptions: [],
};

export const getFamilyData = (): FamilyData => {
  try {
    const raw = localStorage.getItem(FAMILY_KEY);
    if (!raw) return { ...emptyFamily, subscriptions: [] };
    const parsed = JSON.parse(raw);
    return { ...emptyFamily, ...parsed, subscriptions: parsed.subscriptions || [] };
  } catch {
    return { ...emptyFamily, subscriptions: [] };
  }
};

export const saveFamilyData = (data: FamilyData) => {
  localStorage.setItem(FAMILY_KEY, JSON.stringify(data));
};

export const getGroupData = (): GroupExpensesData => {
  try {
    const raw = localStorage.getItem(GROUP_KEY);
    if (!raw) return { groups: [] };
    const parsed = JSON.parse(raw);
    const groups = Array.isArray(parsed?.groups) ? parsed.groups : [];
    return {
      groups: groups.map((g: ExpenseGroup) => ({
        ...g,
        members: Array.isArray(g.members) ? g.members : [],
        expenses: Array.isArray(g.expenses) ? g.expenses : [],
        settlements: Array.isArray(g.settlements) ? g.settlements : [],
      })),
    };
  } catch {
    return { groups: [] };
  }
};

export const saveGroupData = (data: GroupExpensesData) => {
  localStorage.setItem(GROUP_KEY, JSON.stringify(data));
};

// ---------- Rates Catalog ----------

const DEFAULT_RATES: RateCategory[] = [
  { id: "r-school-fee", name: "School Fees", defaultAmount: 0, scope: "child", icon: "🎒", recurring: true, recurrenceFreq: "monthly" },
  { id: "r-uniform", name: "Uniform & Accessories", defaultAmount: 0, scope: "child", icon: "👕" },
  { id: "r-books", name: "Books & Stationery", defaultAmount: 0, scope: "child", icon: "📚" },
  { id: "r-tuition", name: "Tuition", defaultAmount: 0, scope: "child", icon: "✏️", recurring: true, recurrenceFreq: "monthly" },
  { id: "r-medical-c", name: "Child Medical", defaultAmount: 0, scope: "child", icon: "💊" },
  { id: "r-toys", name: "Toys & Outing", defaultAmount: 0, scope: "child", icon: "🎁" },
  { id: "r-clothes-w", name: "Wife Clothing", defaultAmount: 0, scope: "wife", icon: "👗" },
  { id: "r-jewellery", name: "Jewellery", defaultAmount: 0, scope: "wife", icon: "💍" },
  { id: "r-medical-w", name: "Wife Medical", defaultAmount: 0, scope: "wife", icon: "🏥" },
  { id: "r-beauty", name: "Beauty / Salon", defaultAmount: 0, scope: "wife", icon: "💄" },
  { id: "r-allowance", name: "Monthly Allowance", defaultAmount: 0, scope: "wife", icon: "💵", recurring: true, recurrenceFreq: "monthly" },
  { id: "r-grocery", name: "Grocery", defaultAmount: 0, scope: "household", icon: "🛒", recurring: true, recurrenceFreq: "weekly" },
  { id: "r-utilities", name: "Utilities", defaultAmount: 0, scope: "household", icon: "💡", recurring: true, recurrenceFreq: "monthly" },
];

export const getRatesCatalog = (): RatesCatalog => {
  try {
    const raw = localStorage.getItem(RATES_KEY);
    if (!raw) return { categories: DEFAULT_RATES };
    const parsed = JSON.parse(raw);
    return { categories: parsed.categories?.length ? parsed.categories : DEFAULT_RATES };
  } catch {
    return { categories: DEFAULT_RATES };
  }
};

export const saveRatesCatalog = (data: RatesCatalog) => {
  localStorage.setItem(RATES_KEY, JSON.stringify(data));
};

// ---------- Notifications ----------

export const getNotifications = (): AppNotification[] => {
  try {
    const raw = localStorage.getItem(NOTIF_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
};

export const saveNotifications = (list: AppNotification[]) => {
  localStorage.setItem(NOTIF_KEY, JSON.stringify(list));
};

export const addNotification = (n: Omit<AppNotification, "id" | "createdAt" | "status">) => {
  const list = getNotifications();
  if (n.dedupeKey && list.some(x => x.dedupeKey === n.dedupeKey && x.status === "unread")) return;
  const next: AppNotification = {
    ...n,
    id: uid(),
    createdAt: new Date().toISOString(),
    status: "unread",
  };
  saveNotifications([next, ...list].slice(0, 200));
};

// ---------- Recurring & Notification Generator ----------

const addInterval = (iso: string, freq: "weekly" | "monthly" | "yearly"): string => {
  const d = new Date(iso);
  if (freq === "weekly") d.setDate(d.getDate() + 7);
  else if (freq === "monthly") d.setMonth(d.getMonth() + 1);
  else d.setFullYear(d.getFullYear() + 1);
  return d.toISOString();
};

const isDue = (iso?: string) => !!iso && new Date(iso).getTime() <= Date.now();

const processOwnerExpenses = (
  list: ExpenseEntry[],
  ownerType: NonNullable<ExpenseEntry["ownerType"]>,
  ownerId: string,
  ownerName: string,
): { next: ExpenseEntry[]; created: number } => {
  let created = 0;
  const next: ExpenseEntry[] = [];
  for (const e of list) {
    if (e.hidden) {
      next.push(e);
      continue;
    }
    if (e.recurring && e.recurrenceFreq && !e.parentRecurringId) {
      const due = e.nextDueDate || addInterval(e.date, e.recurrenceFreq);
      let cursor = due;
      const generated: ExpenseEntry[] = [];
      let safety = 0;
      while (isDue(cursor) && safety < 24) {
        generated.push({
          id: uid(),
          amount: e.amount,
          category: e.category,
          description: e.description,
          date: cursor,
          paid: false,
          parentRecurringId: e.id,
          ownerType, ownerId,
        });
        addNotification({
          title: `Recurring: ${e.description}`,
          description: `${ownerName} — ${e.category} (${new Date(cursor).toLocaleDateString()})`,
          type: "recurring",
          priority: "medium",
          dueDate: cursor,
          refType: ownerType,
          refId: ownerId,
          dedupeKey: `rec-${e.id}-${cursor.slice(0, 10)}`,
        });
        cursor = addInterval(cursor, e.recurrenceFreq);
        safety++;
      }
      created += generated.length;
      next.push({ ...e, nextDueDate: cursor }, ...generated);
    } else {
      next.push(e);
    }

    // Overdue notification (>7 days since date, still unpaid, not a template, not hidden)
    if (!e.paid && !e.recurring && e.amount > 0) {
      const ageDays = (Date.now() - new Date(e.date).getTime()) / 86400000;
      if (ageDays > 7) {
        addNotification({
          title: "Overdue payment",
          description: `${ownerName} — ${e.description} (${e.amount.toFixed(2)})`,
          type: "payment",
          priority: "high",
          dueDate: e.date,
          refType: ownerType,
          refId: ownerId,
          dedupeKey: `overdue-${e.id}`,
        });
      }
    }
  }
  return { next, created };
};

/** Run on app open. Generates due recurring expenses + smart notifications. */
export const runRecurringEngine = () => {
  const data = getFamilyData();
  let changed = false;

  data.wives = data.wives.map(w => {
    const { next, created } = processOwnerExpenses(w.expenses, "wife", w.id, w.name);
    if (created > 0) changed = true;
    return { ...w, expenses: next };
  });
  data.children = data.children.map(c => {
    const { next, created } = processOwnerExpenses(c.expenses, "child", c.id, c.name);
    if (created > 0) changed = true;
    return { ...c, expenses: next };
  });
  data.parents = data.parents.map(p => {
    const { next, created } = processOwnerExpenses(p.expenses, "parent", p.id, p.name);
    if (created > 0) changed = true;
    return { ...p, expenses: next };
  });
  data.siblings = data.siblings.map(s => {
    const { next, created } = processOwnerExpenses(s.expenses, "sibling", s.id, s.name);
    if (created > 0) changed = true;
    return { ...s, expenses: next };
  });

  // Birthdays for children & wives (next 7 days)
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const upcoming = (dob?: string) => {
    if (!dob) return null;
    const d = new Date(dob);
    const nx = new Date(today.getFullYear(), d.getMonth(), d.getDate());
    if (nx < today) nx.setFullYear(today.getFullYear() + 1);
    const days = Math.round((nx.getTime() - today.getTime()) / 86400000);
    return days <= 7 ? { days, next: nx } : null;
  };
  data.children.forEach(c => {
    const u = upcoming(c.dob);
    if (u) addNotification({
      title: `🎂 ${c.name}'s birthday in ${u.days} days`,
      description: `Plan a gift / event for ${c.name}`,
      type: "event", priority: u.days <= 2 ? "high" : "medium",
      dueDate: u.next.toISOString(),
      refType: "child", refId: c.id,
      dedupeKey: `bday-child-${c.id}-${u.next.getFullYear()}`,
    });
  });

  // Loan due reminders
  data.loans.filter(l => l.status === "active" && l.dueDate).forEach(l => {
    const days = (new Date(l.dueDate!).getTime() - Date.now()) / 86400000;
    if (days <= 7 && days >= -30) {
      addNotification({
        title: days < 0 ? `Loan overdue: ${l.counterparty}` : `Loan due in ${Math.ceil(days)} days`,
        description: `${l.type === "borrowed" ? "You owe" : "Owed to you"}: ${l.counterparty}`,
        type: "payment", priority: days < 0 ? "high" : "medium",
        dueDate: l.dueDate, refType: "loan", refId: l.id,
        dedupeKey: `loan-${l.id}-${l.dueDate?.slice(0, 10)}`,
      });
    }
  });

  if (changed) saveFamilyData(data);

  notifyFamilyDues(getFamilyData());

  // Subscription due reminders (next 7 days)
  const fam = getFamilyData();
  (fam.subscriptions || [])
    .filter((s) => s.active && s.nextDueDate)
    .forEach((s) => {
      const days = (new Date(s.nextDueDate).getTime() - Date.now()) / 86400000;
      if (days <= 7 && days >= -3) {
        addNotification({
          title: days < 0 ? `Overdue: ${s.name}` : `Due soon: ${s.name}`,
          description: `${s.ownerName || s.category || "Subscription"} — ${s.amount}`,
          type: "payment",
          priority: days < 0 ? "high" : "medium",
          dueDate: s.nextDueDate,
          refType: "subscription",
          refId: s.id,
          dedupeKey: `sub-due-${s.id}-${s.nextDueDate.slice(0, 10)}`,
        });
      }
    });
};


const monthStamp = () => new Date().toISOString().slice(0, 7);

const dueThisMonth = (dayOfMonth: number) => {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const due = new Date(now.getFullYear(), now.getMonth(), Math.min(28, Math.max(1, dayOfMonth || 1)));
  const days = Math.round((due.getTime() - now.getTime()) / 86400000);
  return { days, due };
};

/** One reminder per item per month for support, fees, medicine, games, kits, and remittances. */
const notifyFamilyDues = (data: FamilyData) => {
  const stamp = monthStamp();
  const remind = (days: number) => days <= 7 && days >= -3;

  data.wives.forEach((w) => {
    const support = wifeSupportAmount(w);
    const { days, due } = dueThisMonth(1);
    if (support > 0 && remind(days)) {
      addNotification({
        title: `Support due: ${w.name}`,
        description: `${w.supportType === "earning" ? `${w.supportPercent ?? 20}% of her income` : "Depends on you"} — ${support.toFixed(0)}`,
        type: "payment",
        priority: days <= 0 ? "high" : "medium",
        dueDate: due.toISOString(),
        refType: "wife",
        refId: w.id,
        dedupeKey: `support-wife-${w.id}-${stamp}`,
      });
    }
    if (w.pregnant && remind(days)) {
      addNotification({
        title: `Care plan: ${w.name} is pregnant`,
        description: "Check prenatal costs for this month",
        type: "reminder",
        priority: "medium",
        dueDate: due.toISOString(),
        refType: "wife",
        refId: w.id,
        dedupeKey: `pregnant-${w.id}-${stamp}`,
      });
    }
  });

  data.children.forEach((c) => {
    if ((c.monthlyFee || 0) > 0) {
      const { days, due } = dueThisMonth(c.feeDueDay || 1);
      if (remind(days)) {
        addNotification({
          title: days < 0 ? `Fee overdue: ${c.name}` : `School fee: ${c.name}`,
          description: `${c.schoolName || "Fee"} — ${c.monthlyFee} due on day ${c.feeDueDay || 1}`,
          type: "payment",
          priority: days <= 0 ? "high" : "medium",
          dueDate: due.toISOString(),
          refType: "child",
          refId: c.id,
          dedupeKey: `fee-${c.id}-${stamp}`,
        });
      }
    }
    if (c.unwell && (c.medicineMonthly || 0) > 0) {
      const { days, due } = dueThisMonth(1);
      if (remind(days)) {
        addNotification({
          title: `Medicine: ${c.name}`,
          description: `${c.medicineMonthly} for ${c.medicineMonths || "ongoing"} months`,
          type: "payment",
          priority: "high",
          dueDate: due.toISOString(),
          refType: "child",
          refId: c.id,
          dedupeKey: `med-${c.id}-${stamp}`,
        });
      }
    }
    if (c.unwell && (c.treatmentMonthly || 0) > 0) {
      const { days, due } = dueThisMonth(1);
      if (remind(days)) {
        addNotification({
          title: `Treatment: ${c.name}`,
          description: `${c.treatmentMonthly} for ${c.treatmentMonths || "ongoing"} months`,
          type: "payment",
          priority: "high",
          dueDate: due.toISOString(),
          refType: "child",
          refId: c.id,
          dedupeKey: `treat-${c.id}-${stamp}`,
        });
      }
    }
    if (c.playsPlaystation && (c.gamesPerMonth || 0) > 0) {
      const { days, due } = dueThisMonth(1);
      if (remind(days)) {
        addNotification({
          title: `Games: ${c.name}`,
          description: `${c.gamesPerMonth} games × ${c.gamePrice || 0}`,
          type: "payment",
          priority: "low",
          dueDate: due.toISOString(),
          refType: "child",
          refId: c.id,
          dedupeKey: `games-${c.id}-${stamp}`,
        });
      }
    }
    if (c.inSports && (c.sportsKitCost || 0) > 0) {
      const list = getNotifications();
      const key = `kit-${c.id}`;
      if (!list.some((n) => n.dedupeKey === key)) {
        addNotification({
          title: `Sports kit: ${c.name}`,
          description: `Full new kit — ${c.sportsKitCost}`,
          type: "payment",
          priority: "medium",
          refType: "child",
          refId: c.id,
          dedupeKey: key,
        });
      }
    }
  });

  const remindAllowance = (
    person: { id: string; name: string; monthlyAllowance?: number; allowanceCurrency?: string },
    refType: "parent" | "sibling",
  ) => {
    if (!(person.monthlyAllowance || 0)) return;
    const { days, due } = dueThisMonth(1);
    if (!remind(days)) return;
    addNotification({
      title: `Send support: ${person.name}`,
      description: `${person.monthlyAllowance} ${person.allowanceCurrency || ""}`.trim(),
      type: "payment",
      priority: "high",
      dueDate: due.toISOString(),
      refType,
      refId: person.id,
      dedupeKey: `allow-${refType}-${person.id}-${stamp}`,
    });
  };
  data.parents.forEach((p) => remindAllowance(p, "parent"));
  data.siblings.forEach((s) => remindAllowance(s, "sibling"));
};

const TAX_BRACKETS: Record<string, { min: number; max: number; rate: number }[]> = {
  canada: [
    { min: 0, max: 57375, rate: 15 },
    { min: 57375, max: 114750, rate: 20.5 },
    { min: 114750, max: 177882, rate: 26 },
    { min: 177882, max: 253414, rate: 29 },
    { min: 253414, max: Infinity, rate: 33 },
  ],
  usa: [
    { min: 0, max: 11600, rate: 10 },
    { min: 11600, max: 47150, rate: 12 },
    { min: 47150, max: 100525, rate: 22 },
    { min: 100525, max: 191950, rate: 24 },
    { min: 191950, max: 243725, rate: 32 },
    { min: 243725, max: 609350, rate: 35 },
    { min: 609350, max: Infinity, rate: 37 },
  ],
  pakistan: [
    { min: 0, max: 600000, rate: 0 },
    { min: 600000, max: 1200000, rate: 2.5 },
    { min: 1200000, max: 2400000, rate: 12.5 },
    { min: 2400000, max: 3600000, rate: 22.5 },
    { min: 3600000, max: 6000000, rate: 27.5 },
    { min: 6000000, max: Infinity, rate: 35 },
  ],
  uae: [{ min: 0, max: Infinity, rate: 0 }],
  ksa: [{ min: 0, max: Infinity, rate: 0 }],
};

export const yearlyProgressiveTax = (country: string, yearlyIncome: number) =>
  progressiveTax(yearlyIncome, TAX_BRACKETS[country] || TAX_BRACKETS.canada);

const progressiveTax = (income: number, brackets: { min: number; max: number; rate: number }[]) => {
  if (income <= 0) return 0;
  let tax = 0;
  for (const bracket of brackets) {
    if (income <= bracket.min) break;
    const slice = Math.min(income, bracket.max) - bracket.min;
    if (slice > 0) tax += slice * (bracket.rate / 100);
  }
  return tax;
};

/** Recurring family costs, plus the gross income that still leaves 20% to save after tax. */
export const goodLifeTarget = (currency: string, country: string) => {
  const data = getFamilyData();
  let monthly = 0;
  let oneTime = 0;
  data.wives.forEach((w) => {
    monthly += wifeSupportAmount(w) + sumExpenses(w.expenses);
  });
  data.children.forEach((c) => {
    monthly += childMonthlyNeeds(c) + sumExpenses(c.expenses);
    if (c.inSports) oneTime += c.sportsKitCost || 0;
  });
  data.parents.forEach((p) => {
    monthly += allowanceInPrimary(p, currency) + sumExpenses(p.expenses);
  });
  data.siblings.forEach((s) => {
    monthly += allowanceInPrimary(s, currency) + sumExpenses(s.expenses);
  });
  data.household.filter((h) => !h.hidden).forEach((h) => {
    monthly += h.amount;
  });

  const monthlyTakeHome = monthly / 0.8;
  const yearlyNet = monthlyTakeHome * 12;
  const brackets = TAX_BRACKETS[country] || TAX_BRACKETS.canada;
  let low = yearlyNet;
  let high = Math.max(yearlyNet * 3, yearlyNet + 1);
  for (let i = 0; i < 48; i++) {
    const mid = (low + high) / 2;
    if (mid - progressiveTax(mid, brackets) >= yearlyNet) high = mid;
    else low = mid;
  }

  return {
    monthlyCosts: monthly,
    oneTime,
    monthlyTakeHome,
    monthlyGross: high / 12,
    yearlyGross: high,
  };
};

/** Of this gross monthly income, how much covers the household and how much can stay safe. */
export const incomeUsePlan = (currency: string, country: string, monthlyGross: number) => {
  const target = goodLifeTarget(currency, country);
  const brackets = TAX_BRACKETS[country] || TAX_BRACKETS.canada;
  const yearly = Math.max(0, monthlyGross) * 12;
  const takeHome = (yearly - progressiveTax(yearly, brackets)) / 12;
  const use = Math.min(takeHome, target.monthlyCosts);
  const safe = Math.max(0, takeHome - target.monthlyCosts);
  const short = Math.max(0, target.monthlyCosts - takeHome);
  return { takeHome, use, safe, short, gross: monthlyGross, costs: target.monthlyCosts };
};

export const familySpendSlices = (currency: string) => {
  const data = getFamilyData();
  const categories: Record<string, number> = {};
  const add = (name: string, amount: number) => {
    if (amount > 0) categories[name] = (categories[name] || 0) + amount;
  };
  const people: { name: string; value: number }[] = [];

  data.wives.forEach((w) => {
    const support = wifeSupportAmount(w);
    add("Wife support", support);
    add("Wife expenses", sumExpenses(w.expenses));
    if (support + sumExpenses(w.expenses) > 0) {
      people.push({ name: w.name, value: support + sumExpenses(w.expenses) });
    }
  });
  data.children.forEach((c) => {
    if (c.monthlyFee) add("School fees", c.monthlyFee);
    if (c.unwell) {
      add("Medicine", c.medicineMonthly || 0);
      add("Treatment", c.treatmentMonthly || 0);
    }
    if (c.playsPlaystation) add("Games", (c.gamesPerMonth || 0) * (c.gamePrice || 0));
    if (c.inSports) add("Sports kits", c.sportsKitCost || 0);
    add("Other child costs", sumExpenses(c.expenses));
    const own = sumExpenses(c.expenses) + childMonthlyNeeds(c) + (c.inSports ? c.sportsKitCost || 0 : 0);
    if (own > 0) people.push({ name: c.name, value: own });
  });
  data.parents.forEach((p) => add("Parents", allowanceInPrimary(p, currency) + sumExpenses(p.expenses)));
  data.siblings.forEach((s) => add("Relatives", allowanceInPrimary(s, currency) + sumExpenses(s.expenses)));
  data.household.filter((h) => !h.hidden).forEach((h) => add("Household", h.amount));

  return {
    categories: Object.entries(categories)
      .map(([name, value]) => ({ name, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value),
    people: people.sort((a, b) => b.value - a.value).slice(0, 10),
  };
};

// ---------- Calculations ----------

export const sumExpenses = (entries: { amount: number; hidden?: boolean }[]) =>
  entries.reduce((s, e) => s + (e.hidden ? 0 : (Number(e.amount) || 0)), 0);

export const toPrimaryCurrency = (amount: number, from: string | undefined, primary: string) =>
  convertCurrency(amount, from || primary, primary);

export const allowanceInPrimary = (
  person: { monthlyAllowance?: number; allowanceCurrency?: string },
  primary: string,
) => toPrimaryCurrency(person.monthlyAllowance || 0, person.allowanceCurrency, primary);

export const wifeSupportAmount = (wife: Wife) => {
  if (wife.supportType === "earning") {
    const pct = wife.supportPercent ?? 20;
    return ((wife.ownMonthlyIncome || 0) * pct) / 100;
  }
  return wife.monthlyAllowance || 0;
};

export const childMonthlyNeeds = (child: Child) => {
  let total = child.monthlyFee || 0;
  if (child.unwell) total += (child.medicineMonthly || 0) + (child.treatmentMonthly || 0);
  if (child.playsPlaystation) total += (child.gamesPerMonth || 0) * (child.gamePrice || 0);
  return total;
};

export const wifeTotal = (data: FamilyData, wifeId: string) => {
  const wife = data.wives.find(w => w.id === wifeId);
  if (!wife) return 0;
  const wifeSpend = sumExpenses(wife.expenses);
  const childSpend = data.children
    .filter(c => c.motherId === wifeId)
    .reduce((s, c) => s + sumExpenses(c.expenses) + childMonthlyNeeds(c), 0);
  return wifeSpend + wifeSupportAmount(wife) + childSpend;
};

export const loanOutstanding = (loan: { amount: number; payments: { amount: number }[] }) =>
  Math.max(0, loan.amount - loan.payments.reduce((s, p) => s + p.amount, 0));

export const calcZakat = (totalWealth: number) => +(totalWealth * 0.025).toFixed(2);

// ---------- Group expense split logic ----------

export const computeSplits = (
  amount: number,
  members: { id: string }[],
  mode: GroupExpense["splitMode"],
  custom?: { memberId: string; value: number }[]
): { memberId: string; share: number }[] => {
  if (mode === "equal") {
    const per = +(amount / members.length).toFixed(2);
    const splits = members.map((m) => ({ memberId: m.id, share: per }));
    const diff = +(amount - splits.reduce((s, x) => s + x.share, 0)).toFixed(2);
    if (diff !== 0 && splits.length > 0) {
      splits[splits.length - 1].share = +(splits[splits.length - 1].share + diff).toFixed(2);
    }
    return splits;
  }
  if (mode === "unequal") {
    return (custom || []).map(c => ({ memberId: c.memberId, share: +c.value.toFixed(2) }));
  }
  if (mode === "percentage") {
    return (custom || []).map(c => ({ memberId: c.memberId, share: +((amount * c.value) / 100).toFixed(2) }));
  }
  // shares
  const totalShares = (custom || []).reduce((s, c) => s + c.value, 0) || 1;
  return (custom || []).map(c => ({ memberId: c.memberId, share: +((amount * c.value) / totalShares).toFixed(2) }));
};

// Net balance per member: positive = they are owed money; negative = they owe money
export const computeBalances = (group: ExpenseGroup): Record<string, number> => {
  const bal: Record<string, number> = {};
  group.members.forEach(m => (bal[m.id] = 0));
  for (const e of group.expenses) {
    bal[e.payerId] = (bal[e.payerId] || 0) + e.amount;
    for (const s of e.splits) {
      bal[s.memberId] = (bal[s.memberId] || 0) - s.share;
    }
  }
  for (const s of group.settlements) {
    bal[s.fromId] = (bal[s.fromId] || 0) + s.amount; // payer reduces their debt
    bal[s.toId] = (bal[s.toId] || 0) - s.amount;
  }
  Object.keys(bal).forEach(k => (bal[k] = +bal[k].toFixed(2)));
  return bal;
};

// Greedy debt simplification: returns minimal transactions
export const simplifyDebts = (
  balances: Record<string, number>
): { fromId: string; toId: string; amount: number }[] => {
  const creditors: { id: string; amt: number }[] = [];
  const debtors: { id: string; amt: number }[] = [];
  Object.entries(balances).forEach(([id, amt]) => {
    if (amt > 0.01) creditors.push({ id, amt });
    else if (amt < -0.01) debtors.push({ id, amt: -amt });
  });
  creditors.sort((a, b) => b.amt - a.amt);
  debtors.sort((a, b) => b.amt - a.amt);

  const result: { fromId: string; toId: string; amount: number }[] = [];
  let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amt, creditors[j].amt);
    result.push({ fromId: debtors[i].id, toId: creditors[j].id, amount: +pay.toFixed(2) });
    debtors[i].amt -= pay;
    creditors[j].amt -= pay;
    if (debtors[i].amt < 0.01) i++;
    if (creditors[j].amt < 0.01) j++;
  }
  return result;
};

export const uid = () =>
  (typeof crypto !== "undefined" && "randomUUID" in crypto)
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
