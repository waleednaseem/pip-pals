"use client";

import { useState, useEffect, useRef, useCallback, type KeyboardEvent, type RefObject } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { tabContent } from "@/lib/animations";
import { TradingPair, TradeEntry, Totals, CalculatorInputs } from "@/types/calculator";
import { calculateTrade } from "@/utils/calculator";
import {
  saveTradeToStorage,
  getTradesFromStorage,
  clearTradesFromStorage,
  saveSelectedPair,
  getSelectedPair,
  clearSelectedPair,
  exportTradesToCSV,
} from "@/utils/storage";
import PairSelector from "@/components/PairSelector";
import CalculatorForm from "@/components/CalculatorForm";
import TradeHistory from "@/components/TradeHistory";
import TotalsSummary from "@/components/TotalsSummary";
import TimeConversion from "@/components/TimeConversion";
import DynamicCalculator from "@/components/DynamicCalculator";
import LotFitCalculator from "@/components/LotFitCalculator";
import FtmoCalculator from "@/components/FtmoCalculator";
import { Lifeline } from "@/components/Lifeline";
import { TaxHistory } from "@/components/TaxHistory";
import CanadaFundCalculator from "@/components/CanadaFundCalculator";
import CurrencyConverter from "@/components/CurrencyConverter";
import MarketUpdates from "@/components/MarketUpdates";
import TradingSignals from "@/components/TradingSignals";
import BusinessIdeas from "@/components/BusinessIdeas";
import { getLifelineData } from "@/utils/lifeline";
import { GroupExpenses } from "@/components/GroupExpenses";
import { KanbanHub } from "@/components/KanbanHub";
import { Notifications } from "@/components/Notifications";
import { MentalHealthHub } from "@/components/mental-health/MentalHealthHub";
import { AdvertisingTab } from "@/components/AdvertisingTab";
import { AppShell } from "@/components/layout/AppShell";
import { runRecurringEngine, getNotifications } from "@/utils/family";
import { refreshDailyRates } from "@/utils/exchangeRates";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/AuthContext";
import { canAccessOwnerTab } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Plus,
  Trash,
  Download,
  History,
  Clock,
  X,
  FileText,
  FileDown,
  RotateCcw,
  PlusCircle,
  Eye,
  EyeOff,
  Wallet,
  ChevronDown,
  Check,
  Landmark,
  HandCoins,
  CalendarDays,
  Copy,
  Sparkles,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowDownToLine,
  ArrowUpFromLine,
  CalendarClock,
  Flag,
  Cloud,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import jsPDF from "jspdf";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  EXPENSE_HISTORY_KEY,
  EXPENSE_STORAGE_KEY,
  mergeExpenseCloudOnce,
  flushExpenseDataToCloudNow,
  writeExpenseLocal,
} from "@/lib/expenseCloudSync";

const Index = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const [selectedPair, setSelectedPair] = useState<TradingPair | null>(null);
  const [activeTab, setActiveTab] = useState(() => {
    const fromUrl = searchParams.get("tab");
    if (fromUrl === "expense-divider") return "group-expenses";
    if (fromUrl && fromUrl !== "studio") return fromUrl;
    return "canada";
  });
  const [trades, setTrades] = useState<TradeEntry[]>([]);
  const [unreadNotif, setUnreadNotif] = useState(0);
  
  const { toast } = useToast();

  useEffect(() => {
    const savedPair = getSelectedPair();
    if (savedPair) {
      setSelectedPair(savedPair);
      setTrades(getTradesFromStorage());
      const fromUrl = searchParams.get("tab");
      if (!fromUrl || fromUrl === "studio") {
        setActiveTab("calculator");
      }
    }
    // Lazy recurring engine + notification refresh on app open
    runRecurringEngine();
    void refreshDailyRates();
    setUnreadNotif(getNotifications().filter(n => n.status === "unread").length);
    const onFocus = () => setUnreadNotif(getNotifications().filter(n => n.status === "unread").length);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  useEffect(() => {
    setUnreadNotif(getNotifications().filter(n => n.status === "unread").length);
  }, [activeTab]);

  const handleSelectPair = (pair: TradingPair) => {
    setSelectedPair(pair);
    saveSelectedPair(pair);
    toast({
      title: "Pair selected",
      description: `Now calculating for ${pair}`,
    });
  };

  const handleCalculate = (inputs: CalculatorInputs) => {
    if (!selectedPair) return;

    const trade = calculateTrade(inputs, selectedPair);
    saveTradeToStorage(trade);
    setTrades((prev) => [...prev, trade]);

    toast({
      title: "Trade added",
      description: `${trade.direction} ${trade.pair} - ${trade.profit.amount >= 0 ? "Profit" : "Loss"}: ${trade.profit.amount.toFixed(2)} ${trade.profit.currency}`,
    });
  };

  const handleClearHistory = () => {
    clearTradesFromStorage();
    setTrades([]);
    toast({
      title: "History cleared",
      description: "All trade calculations have been removed",
    });
  };

  const handleExportCSV = () => {
    exportTradesToCSV(trades);
    toast({
      title: "Export successful",
      description: "CSV file has been downloaded",
    });
  };

  const handleChangePair = () => {
    if (trades.length > 0) {
      const ok = window.confirm(
        "Changing the pair will clear all trade history. Continue?"
      );
      if (!ok) return;
    }
    clearSelectedPair();
    clearTradesFromStorage();
    setSelectedPair(null);
    setTrades([]);
    setActiveTab((tab) =>
      tab === "calculator" || tab === "totals" ? "pair" : tab
    );
    toast({
      title: "Pair changed",
      description: "History cleared. Select a new pair to continue",
    });
  };

  const calculateTotals = (): Totals => {
    const totalTrades = trades.length;
    const totalPipsSigned = trades.reduce((sum, trade) => {
      const signedPips =
        trade.direction === "BUY"
          ? trade.exit > trade.entry
            ? trade.pips
            : -trade.pips
          : trade.entry > trade.exit
          ? trade.pips
          : -trade.pips;
      return sum + signedPips;
    }, 0);
    const totalPipsAbsolute = trades.reduce((sum, trade) => sum + trade.pips, 0);
    const totalProfitAmount = trades.reduce(
      (sum, trade) => sum + trade.profit.amount,
      0
    );

    return {
      totalTrades,
      totalPipsSigned: parseFloat(totalPipsSigned.toFixed(2)),
      totalPipsAbsolute: parseFloat(totalPipsAbsolute.toFixed(2)),
      totalProfit: {
        amount: parseFloat(totalProfitAmount.toFixed(2)),
        currency: trades[0]?.profit.currency || "USD",
      },
    };
  };

  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab === "studio") {
      router.replace("/studio");
      return;
    }
    if (tab) setActiveTab(tab);
  }, [searchParams, router]);

  useEffect(() => {
    if (!selectedPair && (activeTab === "calculator" || activeTab === "totals")) {
      setActiveTab("canada");
    }
  }, [selectedPair, activeTab]);

  useEffect(() => {
    if (authLoading) return;
    if (!canAccessOwnerTab(activeTab, user?.email)) {
      setActiveTab("canada");
    }
  }, [activeTab, authLoading, user?.email]);

  const totals = calculateTotals();

  return (
    <AppShell
      activeTab={activeTab}
      selectedPair={selectedPair}
      unreadNotif={unreadNotif}
      hasHistory={trades.length > 0}
      onNavigate={(tab) => {
        if (tab === "studio") router.push("/studio");
        else if (!canAccessOwnerTab(tab, user?.email)) return;
        else setActiveTab(tab);
      }}
      onClearHistory={handleClearHistory}
      onExportCSV={handleExportCSV}
      onChangePair={handleChangePair}
    >
      <div className="mx-auto w-full min-w-0 max-w-7xl">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full min-w-0">
          <TabsContent value="calculator" className="mt-0 min-w-0 space-y-5 focus-visible:outline-none">
            <AnimatePresence mode="wait">
              <motion.div
                key="calculator"
                initial="hidden"
                animate="visible"
                exit="exit"
                variants={tabContent}
                className="min-w-0 max-w-full space-y-5 [contain:inline-size]"
              >
                {selectedPair && <CalculatorForm pair={selectedPair} onCalculate={handleCalculate} />}
                <TradeHistory trades={trades} />
              </motion.div>
            </AnimatePresence>
          </TabsContent>

          <TabsContent value="converter" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="converter" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><CurrencyConverter /></motion.div>
          </TabsContent>

          <TabsContent value="market-updates" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="market" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><MarketUpdates /></motion.div>
          </TabsContent>

          <TabsContent value="trading-signals" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="signals" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><TradingSignals /></motion.div>
          </TabsContent>

          <TabsContent value="business-ideas" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="biz" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><BusinessIdeas /></motion.div>
          </TabsContent>

          <TabsContent value="dynamic-calc" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="dynCalc" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><DynamicCalculator pair={selectedPair} /></motion.div>
          </TabsContent>

          <TabsContent value="lotfit" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="lotfit" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><LotFitCalculator /></motion.div>
          </TabsContent>

          <TabsContent value="ftmo" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="ftmo" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><FtmoCalculator /></motion.div>
          </TabsContent>

          <TabsContent value="time-convert" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="time" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><TimeConversion /></motion.div>
          </TabsContent>

          <TabsContent value="lifeline" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="lifeline" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><Lifeline /></motion.div>
          </TabsContent>

          <TabsContent value="group-expenses" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="grpExp" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><GroupExpenses /></motion.div>
          </TabsContent>

          <TabsContent value="kanban" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="kanban" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><KanbanHub /></motion.div>
          </TabsContent>

          <TabsContent value="mental-health" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="mental" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><MentalHealthHub /></motion.div>
          </TabsContent>

          <TabsContent value="advertising" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="ads" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><AdvertisingTab /></motion.div>
          </TabsContent>

          <TabsContent value="notifications" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="notifs" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]">
              <Notifications onNavigate={(t) => {
                if (t.type === "wife" || t.type === "child") setActiveTab("lifeline");
                else if (t.type === "loan") setActiveTab("lifeline");
                else if (t.type === "household") setActiveTab("lifeline");
              }} />
            </motion.div>
          </TabsContent>

          <TabsContent value="tax" className="mt-6 min-w-0 focus-visible:outline-none">
            <div className="min-w-0 max-w-full [contain:inline-size]">
            {(() => {
              const lifelineData = getLifelineData();
              if (!lifelineData) {
                return (
                  <div className="text-center py-12 text-muted-foreground">
                    Please setup your Lifeline first to track tax payments
                  </div>
                );
              }
              return (
                <TaxHistory 
                  taxPayments={lifelineData.taxPayments || []} 
                  currency={lifelineData.settings.currency || "USD"} 
                />
              );
            })()}
            </div>
          </TabsContent>

          <TabsContent value="canada" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="canada" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><CanadaFundCalculator /></motion.div>
          </TabsContent>

          <TabsContent value="salary" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div
              key="salary"
              initial="hidden"
              animate="visible"
              variants={tabContent}
              className="min-w-0 max-w-full [contain:inline-size]"
            >
              <SalaryCalculator />
            </motion.div>
          </TabsContent>

          <TabsContent value="totals" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="totals" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><TotalsSummary totals={totals} /></motion.div>
          </TabsContent>

          <TabsContent value="pair" className="mt-5 min-w-0 focus-visible:outline-none">
            <motion.div key="pair" initial="hidden" animate="visible" variants={tabContent} className="min-w-0 max-w-full [contain:inline-size]"><PairSelector selectedPair={selectedPair} onSelectPair={handleSelectPair} /></motion.div>
          </TabsContent>
        </Tabs>
      </div>
    </AppShell>
  );
};

type MoneySource = "bank" | "pocket";

interface SubExpense {
  id: string;
  name: string;
  amount: number;
  paid?: boolean;
  hidden?: boolean;
  subExpenses: SubExpense[];
  /** Group only: bucket direct line items by calendar day in the active month */
  dailySplit?: boolean;
  /** YYYY-MM-DD within monthKey — for line items under a dailySplit group */
  spentOn?: string;
}

interface ExpenseItem {
  id: string;
  name: string;
  amount: number;
  color: string;
  paid?: boolean;
  hidden?: boolean;
  subExpenses: SubExpense[];
  allowSubExpenses: boolean;
}

interface ReceivablePayment {
  id: string;
  amount: number;
  date: string;
  monthKey?: string;
}

type ReceivableOrigin = "existing" | "balance";
type ReceivableDirection = "in" | "out";
type ReceivablePriority = "urgent" | "high" | "normal" | "low";

interface Receivable {
  id: string;
  name: string;
  amount: number;
  received: boolean;
  /** in = they owe me. out = I owe them. Missing means in. */
  direction?: ReceivableDirection;
  /** existing = already ongoing. balance = move cash with this balance now. */
  origin?: ReceivableOrigin;
  payments?: ReceivablePayment[];
  priority?: ReceivablePriority;
  /** ISO date YYYY-MM-DD — when you plan to receive or pay the rest */
  dueDate?: string;
  /** Month when this decision was added (YYYY-MM) — used for balance-origin cash timing */
  createdMonthKey?: string;
}

const PRIORITY_RANK: Record<ReceivablePriority, number> = {
  urgent: 0,
  high: 1,
  normal: 2,
  low: 3,
};

const normalizePriority = (p?: ReceivablePriority): ReceivablePriority => p ?? "normal";

const priorityLabel = (p: ReceivablePriority) => {
  switch (p) {
    case "urgent":
      return "Urgent";
    case "high":
      return "High";
    case "normal":
      return "Normal";
    case "low":
      return "Low";
  }
};

const priorityBadgeClass = (p: ReceivablePriority) => {
  switch (p) {
    case "urgent":
      return "border-red-500/40 bg-red-500/15 text-red-400";
    case "high":
      return "border-orange-500/40 bg-orange-500/15 text-orange-300";
    case "low":
      return "border-border bg-muted/60 text-muted-foreground";
    default:
      return "border-blue-500/30 bg-blue-500/10 text-blue-300";
  }
};

const dueDateStatus = (dueDate?: string) => {
  if (!dueDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${dueDate}T12:00:00`);
  const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000);
  if (diffDays < 0) {
    return { text: `${Math.abs(diffDays)}d overdue`, overdue: true, className: "text-red-400" };
  }
  if (diffDays === 0) return { text: "Due today", overdue: false, className: "text-amber-400" };
  if (diffDays <= 7) {
    return { text: `Due in ${diffDays}d`, overdue: false, className: "text-amber-300" };
  }
  return {
    text: due.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
    overdue: false,
    className: "text-muted-foreground",
  };
};

const sortReceivablesByUrgency = (list: Receivable[]) =>
  [...list].sort((a, b) => {
    const pa = PRIORITY_RANK[normalizePriority(a.priority)];
    const pb = PRIORITY_RANK[normalizePriority(b.priority)];
    if (pa !== pb) return pa - pb;
    const da = a.dueDate ? new Date(`${a.dueDate}T12:00:00`).getTime() : Number.MAX_SAFE_INTEGER;
    const db = b.dueDate ? new Date(`${b.dueDate}T12:00:00`).getTime() : Number.MAX_SAFE_INTEGER;
    return da - db;
  });

const receivablePaid = (r: Receivable): number => {
  const payments = r.payments ?? [];
  if (payments.length > 0) return payments.reduce((sum, p) => sum + p.amount, 0);
  return r.received ? r.amount : 0;
};

const receivablePending = (r: Receivable): number =>
  Math.max(0, r.amount - receivablePaid(r));

const theyOweMe = (r: Receivable) => r.direction !== "out";

const decisionLabel = (r: Receivable) => {
  const existing = r.origin === "existing";
  if (theyOweMe(r)) return existing ? "They already took from me" : "They took from me now";
  return existing ? "I already took from them" : "I took from them now";
};

const receivableCreatedMonthKey = (r: Receivable): string | undefined => {
  if (r.createdMonthKey) return r.createdMonthKey;
  const payments = r.payments ?? [];
  if (payments.length === 0) return undefined;
  return payments.reduce<string | undefined>((min, p) => {
    if (!p.monthKey) return min;
    if (!min || p.monthKey < min) return p.monthKey;
    return min;
  }, undefined);
};

/** Cash effect on the balance for one calendar month only (no carry-over from prior months). */
const receivableBankEffectForMonth = (r: Receivable, key: string): number => {
  const inMonth = receivableReceivedInMonth(r, key);
  const signedMonthFlow = theyOweMe(r) ? inMonth : -inMonth;

  if (r.origin !== "balance") {
    return signedMonthFlow;
  }

  const created = receivableCreatedMonthKey(r);
  if (created === key) {
    if (theyOweMe(r)) return -r.amount + inMonth;
    return r.amount - inMonth;
  }

  return signedMonthFlow;
};

/** Only payments tagged for this month add to the month balance. */
const receivableReceivedInMonth = (r: Receivable, key: string): number => {
  const payments = r.payments ?? [];
  if (payments.length === 0) return 0;
  return payments
    .filter((p) => p.monthKey === key)
    .reduce((sum, p) => sum + p.amount, 0);
};

/** All leaf amounts in the subtree (hidden rows still count — for ghosted group display). */
const fullSubTreeAmount = (s: SubExpense): number => {
  if (s.subExpenses.length > 0) {
    return s.subExpenses.reduce((sum, c) => sum + fullSubTreeAmount(c), 0);
  }
  return s.amount;
};

const fullExpenseTreeAmount = (e: ExpenseItem): number => {
  if (e.allowSubExpenses && e.subExpenses.length > 0) {
    return e.subExpenses.reduce((sum, s) => sum + fullSubTreeAmount(s), 0);
  }
  return e.amount;
};

const unpaidForSub = (s: SubExpense, parentHidden = false): number => {
  if (s.hidden || parentHidden) return 0;
  if (s.subExpenses.length > 0) {
    const groupHidden = s.hidden || parentHidden;
    return s.subExpenses.reduce((sum, c) => sum + unpaidForSub(c, groupHidden), 0);
  }
  if (s.amount > 0 && !s.paid) return s.amount;
  return 0;
};

const unpaidForExpense = (e: ExpenseItem): number => {
  if (e.hidden) return 0;
  if (e.allowSubExpenses && e.subExpenses.length > 0) {
    return e.subExpenses.reduce((sum, s) => sum + unpaidForSub(s, e.hidden), 0);
  }
  if (e.amount > 0 && !e.paid) return e.amount;
  return 0;
};

/** Wallet left after marking the given unpaid chunk as paid (other unpaid items unchanged). */
const leftAfterPaying = (available: number, unpaidChunk: number) => available - unpaidChunk;

const EXPENSE_DOT_COLORS = [
  "bg-rose-500",
  "bg-orange-500",
  "bg-amber-500",
  "bg-lime-500",
  "bg-emerald-500",
  "bg-teal-500",
  "bg-blue-500",
  "bg-violet-500",
] as const;

const EXPENSE_CARD_TINTS: Record<string, string> = {
  "bg-rose-500": "bg-rose-500/[0.012] border-border border-l-[1.5px] border-l-rose-500/20",
  "bg-orange-500": "bg-orange-500/[0.012] border-border border-l-[1.5px] border-l-orange-500/20",
  "bg-amber-500": "bg-amber-500/[0.014] border-border border-l-[1.5px] border-l-amber-500/20",
  "bg-lime-500": "bg-lime-500/[0.014] border-border border-l-[1.5px] border-l-lime-500/20",
  "bg-emerald-500":
    "bg-emerald-500/[0.012] border-border border-l-[1.5px] border-l-emerald-500/20",
  "bg-teal-500": "bg-teal-500/[0.012] border-border border-l-[1.5px] border-l-teal-500/20",
  "bg-blue-500": "bg-blue-500/[0.012] border-border border-l-[1.5px] border-l-blue-500/20",
  "bg-violet-500": "bg-violet-500/[0.012] border-border border-l-[1.5px] border-l-violet-500/20",
  "bg-sky-500": "bg-sky-500/[0.012] border-border border-l-[1.5px] border-l-sky-500/20",
  "bg-fuchsia-500":
    "bg-fuchsia-500/[0.012] border-border border-l-[1.5px] border-l-fuchsia-500/20",
  "bg-indigo-500": "bg-indigo-500/[0.012] border-border border-l-[1.5px] border-l-indigo-500/20",
  "bg-cyan-500": "bg-cyan-500/[0.012] border-border border-l-[1.5px] border-l-cyan-500/20",
};

const expenseCardTint = (colorClass: string) =>
  EXPENSE_CARD_TINTS[colorClass] ?? "bg-muted/10 border-border border-l-2 border-l-muted-foreground/20";

const sumPaidUnpaidSub = (
  s: SubExpense,
  parentHidden = false,
): { paid: number; unpaid: number } => {
  if (s.hidden || parentHidden) return { paid: 0, unpaid: 0 };
  if (s.subExpenses.length > 0) {
    const groupHidden = s.hidden || parentHidden;
    return s.subExpenses.reduce(
      (acc, c) => {
        const r = sumPaidUnpaidSub(c, groupHidden);
        return { paid: acc.paid + r.paid, unpaid: acc.unpaid + r.unpaid };
      },
      { paid: 0, unpaid: 0 },
    );
  }
  if (s.amount > 0) {
    return s.paid ? { paid: s.amount, unpaid: 0 } : { paid: 0, unpaid: s.amount };
  }
  return { paid: 0, unpaid: 0 };
};

const computePaidUnpaidTotals = (expenseList: ExpenseItem[]) =>
  expenseList.reduce(
    (acc, e) => {
      if (e.hidden) return acc;
      if (e.allowSubExpenses && e.subExpenses.length > 0) {
        const r = e.subExpenses.reduce(
          (a, c) => {
            const x = sumPaidUnpaidSub(c, e.hidden);
            return { paid: a.paid + x.paid, unpaid: a.unpaid + x.unpaid };
          },
          { paid: 0, unpaid: 0 },
        );
        return { paidTotal: acc.paidTotal + r.paid, unpaidTotal: acc.unpaidTotal + r.unpaid };
      }
      if (e.amount > 0) {
        return e.paid
          ? { paidTotal: acc.paidTotal + e.amount, unpaidTotal: acc.unpaidTotal }
          : { paidTotal: acc.paidTotal, unpaidTotal: acc.unpaidTotal + e.amount };
      }
      return acc;
    },
    { paidTotal: 0, unpaidTotal: 0 },
  );

const toMonthKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

const formatMonthKey = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key;
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });
};

const daysInMonthKey = (monthKey: string) => {
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return 31;
  return new Date(y, m, 0).getDate();
};

const ymdInMonthKey = (monthKey: string, day: number) => {
  const [y, m] = monthKey.split("-").map(Number);
  return `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};

const isYmdInMonthKey = (ymd: string, monthKey: string) => ymd.slice(0, 7) === monthKey;

const todayYmdForMonth = (monthKey: string) => {
  const now = new Date();
  const current = toMonthKey(now);
  if (current !== monthKey) return ymdInMonthKey(monthKey, 1);
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const yesterdayYmdForMonth = (monthKey: string) => {
  const base = new Date(`${todayYmdForMonth(monthKey)}T12:00:00`);
  base.setDate(base.getDate() - 1);
  const ymd = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, "0")}-${String(base.getDate()).padStart(2, "0")}`;
  return isYmdInMonthKey(ymd, monthKey) ? ymd : todayYmdForMonth(monthKey);
};

const formatSpentOnLabel = (ymd: string, monthKey: string) => {
  const today = todayYmdForMonth(monthKey);
  const yesterday = yesterdayYmdForMonth(monthKey);
  if (ymd === today) return "Today";
  if (ymd === yesterday) return "Yesterday";
  const d = new Date(`${ymd}T12:00:00`);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
};

const findSubExpenseNode = (expenseList: ExpenseItem[], targetId: string): SubExpense | null => {
  const walk = (subs: SubExpense[]): SubExpense | null => {
    for (const s of subs) {
      if (s.id === targetId) return s;
      const nested = walk(s.subExpenses);
      if (nested) return nested;
    }
    return null;
  };
  for (const e of expenseList) {
    const found = walk(e.subExpenses);
    if (found) return found;
  }
  return null;
};

const partitionSubChildren = (subs: SubExpense[]) => {
  const branches: SubExpense[] = [];
  const leaves: SubExpense[] = [];
  for (const c of subs) {
    if (c.subExpenses.length > 0 || c.amount === 0) branches.push(c);
    else leaves.push(c);
  }
  return { branches, leaves };
};

const groupLeavesBySpentOn = (leaves: SubExpense[], monthKey: string) => {
  const map = new Map<string, SubExpense[]>();
  const fallback = todayYmdForMonth(monthKey);
  for (const leaf of leaves) {
    const key =
      leaf.spentOn && isYmdInMonthKey(leaf.spentOn, monthKey) ? leaf.spentOn : fallback;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(leaf);
  }
  return [...map.entries()].sort(([a], [b]) => b.localeCompare(a));
};

const nextMonthKey = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  d.setMonth(d.getMonth() + 1);
  return toMonthKey(d);
};

const resetPaidSub = (s: SubExpense): SubExpense => ({
  ...s,
  paid: false,
  subExpenses: s.subExpenses.map(resetPaidSub),
});

const resetPaidExpenses = (list: ExpenseItem[]): ExpenseItem[] =>
  list.map((e) => ({
    ...e,
    paid: false,
    subExpenses: e.subExpenses.map(resetPaidSub),
  }));

interface ExpenseData {
  salary: number;
  moneySource?: MoneySource;
  monthKey?: string;
  expenses: ExpenseItem[];
  receivables: Receivable[];
}

interface ExpenseHistoryEntry {
  id: string;
  date: string;
  timestamp: number;
  salary: number;
  moneySource?: MoneySource;
  monthKey?: string;
  expenses: ExpenseItem[];
  totalExpenses: number;
  remaining: number;
  receivables: Receivable[];
  totalReceivable: number;
  received: number;
  pending: number;
}

function submitOnEnter(e: KeyboardEvent, submit: () => void) {
  if (e.key === "Enter") {
    e.preventDefault();
    submit();
  }
}

const SalaryCalculator = () => {
  const { toast } = useToast();
  const { user, historyReady } = useAuth();
  const [salary, setSalary] = useState<number>(0);
  const [moneySource, setMoneySource] = useState<MoneySource>("bank");
  const [monthKey, setMonthKey] = useState<string>(toMonthKey());
  const [showMonthEnd, setShowMonthEnd] = useState(false);
  const [showFinancial, setShowFinancial] = useState(false);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [adding, setAdding] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>("");
  const [newAmount, setNewAmount] = useState<string>("");
  
  // Sub-expense states (works for any nesting level via parent path id)
  const [addingSubFor, setAddingSubFor] = useState<string | null>(null);
  const [newSubName, setNewSubName] = useState<string>("");
  const [newSubAmount, setNewSubAmount] = useState<string>("");
  const [newSubSpentOn, setNewSubSpentOn] = useState<string>(() => todayYmdForMonth(toMonthKey()));
  const subNameInputRef = useRef<HTMLInputElement>(null);
  const addExpenseFormRef = useRef<HTMLDivElement>(null);
  const newExpenseNameRef = useRef<HTMLInputElement>(null);
  const scrollToAddFormPending = useRef(false);
  
  // Receivables (money others owe you)
  const [receivables, setReceivables] = useState<Receivable[]>([]);
  const [addingReceivable, setAddingReceivable] = useState<boolean>(false);
  const [newReceivableName, setNewReceivableName] = useState<string>("");
  const [newReceivableAmount, setNewReceivableAmount] = useState<string>("");
  const [newReceivableOrigin, setNewReceivableOrigin] = useState<ReceivableOrigin | "">("");
  const [newReceivableDirection, setNewReceivableDirection] = useState<ReceivableDirection | "">("");
  const [newReceivablePriority, setNewReceivablePriority] = useState<ReceivablePriority>("normal");
  const [newReceivableDueDate, setNewReceivableDueDate] = useState("");
  const [openReceivableId, setOpenReceivableId] = useState<string | null>(null);
  const [payingReceivableId, setPayingReceivableId] = useState<string | null>(null);
  const [newPaymentAmount, setNewPaymentAmount] = useState<string>("");
  
  // History states
  const [history, setHistory] = useState<ExpenseHistoryEntry[]>([]);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [viewingEntry, setViewingEntry] = useState<ExpenseHistoryEntry | null>(null);
  const expenseHydrated = useRef(false);
  const cloudSyncUnlocked = useRef(false);
  const [cloudPushed, setCloudPushed] = useState(false);
  const expenseSnapshotRef = useRef<ExpenseData>({
    salary: 0,
    moneySource: "bank",
    monthKey: toMonthKey(),
    expenses: [],
    receivables: [],
  });

  const applyExpenseFromLocalStorage = useCallback(() => {
    const saved = localStorage.getItem(EXPENSE_STORAGE_KEY);
    if (saved) {
      try {
        const data: ExpenseData = JSON.parse(saved);
        setSalary(data.salary || 0);
        setMoneySource(data.moneySource === "pocket" ? "pocket" : "bank");
        setMonthKey(data.monthKey || toMonthKey());
        setExpenses(data.expenses || []);
        setReceivables(data.receivables || []);
      } catch (e) {
        console.error("Failed to parse expense data:", e);
      }
    }

    const savedHistory = localStorage.getItem(EXPENSE_HISTORY_KEY);
    if (savedHistory) {
      try {
        const parsed = JSON.parse(savedHistory);
        if (Array.isArray(parsed)) setHistory(parsed);
      } catch (e) {
        console.error("Failed to parse expense history:", e);
      }
    }
  }, []);

  // Load once when ready; merge cloud safely (never wipe with empty). No background polling.
  useEffect(() => {
    if (!historyReady) return;
    let cancelled = false;
    cloudSyncUnlocked.current = false;
    expenseHydrated.current = false;
    setCloudPushed(false);

    void (async () => {
      if (user) await mergeExpenseCloudOnce();
      if (cancelled) return;
      applyExpenseFromLocalStorage();
      expenseHydrated.current = true;
      window.setTimeout(() => {
        cloudSyncUnlocked.current = true;
      }, 0);
    })();

    return () => {
      cancelled = true;
    };
  }, [historyReady, user, applyExpenseFromLocalStorage]);

  useEffect(() => {
    setNewSubSpentOn(todayYmdForMonth(monthKey));
  }, [monthKey]);

  // Local auto-save always; cloud upload only after you add/edit (not on hydrate, not on a timer)
  useEffect(() => {
    expenseSnapshotRef.current = { salary, moneySource, monthKey, expenses, receivables };
    if (!expenseHydrated.current) return;
    const json = JSON.stringify(expenseSnapshotRef.current);
    writeExpenseLocal(EXPENSE_STORAGE_KEY, json);
    if (!cloudSyncUnlocked.current || !user) return;
    localStorage.setItem(EXPENSE_STORAGE_KEY, json);
    setCloudPushed(true);
  }, [salary, moneySource, monthKey, expenses, receivables, user]);

  useEffect(() => {
    if (!expenseHydrated.current) return;
    const json = JSON.stringify(history);
    writeExpenseLocal(EXPENSE_HISTORY_KEY, json);
    if (!cloudSyncUnlocked.current || !user) return;
    localStorage.setItem(EXPENSE_HISTORY_KEY, json);
    setCloudPushed(true);
  }, [history, user]);

  useEffect(() => {
    const flushLocal = () => {
      if (!expenseHydrated.current) return;
      writeExpenseLocal(
        EXPENSE_STORAGE_KEY,
        JSON.stringify(expenseSnapshotRef.current),
      );
    };
    const flushOnHide = () => {
      if (document.visibilityState === "hidden") flushLocal();
    };
    window.addEventListener("beforeunload", flushLocal);
    document.addEventListener("visibilitychange", flushOnHide);
    return () => {
      window.removeEventListener("beforeunload", flushLocal);
      document.removeEventListener("visibilitychange", flushOnHide);
    };
  }, []);

  const persistExpenseBlob = useCallback(
    (data: ExpenseData, options?: { cloud?: boolean }) => {
      if (!expenseHydrated.current) return;
      expenseSnapshotRef.current = data;
      const json = JSON.stringify(data);
      writeExpenseLocal(EXPENSE_STORAGE_KEY, json);
      const pushCloud =
        options?.cloud !== false && Boolean(user) && cloudSyncUnlocked.current;
      if (pushCloud) {
        localStorage.setItem(EXPENSE_STORAGE_KEY, json);
        void flushExpenseDataToCloudNow(json);
        setCloudPushed(true);
      }
    },
    [user],
  );

  const pushHistoryEntry = (label?: string): ExpenseHistoryEntry | null => {
    if (salary === 0 && expenses.length === 0 && receivables.length === 0) {
      return null;
    }

    const now = new Date();
    const totalReceivable = receivables.reduce((sum, r) => sum + r.amount, 0);
    const received = receivables.reduce((sum, r) => sum + receivablePaid(r), 0);
    const { paidTotal: histPaidTotal } = computePaidUnpaidTotals(expenses);
    const histTotalUsed = expenses.reduce((sum, e) => sum + (e.hidden ? 0 : e.amount), 0);
    const cashEffect = receivables.reduce(
      (sum, r) => sum + receivableBankEffectForMonth(r, monthKey),
      0,
    );
    const entry: ExpenseHistoryEntry = {
      id: crypto.randomUUID(),
      date:
        label ||
        now.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
      timestamp: now.getTime(),
      salary,
      moneySource,
      monthKey,
      expenses: JSON.parse(JSON.stringify(expenses)),
      totalExpenses: histTotalUsed,
      remaining: Math.max(0, salary - histPaidTotal + cashEffect),
      receivables: JSON.parse(JSON.stringify(receivables)),
      totalReceivable,
      received,
      pending: Math.max(0, totalReceivable - received),
    };

    setHistory((prev) => [entry, ...prev]);
    return entry;
  };

  const startNewMonth = (mode: "keep" | "fresh") => {
    const closedLabel = `Month end · ${formatMonthKey(monthKey)}`;
    const saved = pushHistoryEntry(closedLabel);
    const nextKey = nextMonthKey(monthKey);

    if (mode === "keep") {
      setExpenses(resetPaidExpenses(expenses));
      setMonthKey(nextKey);
      setShowMonthEnd(false);
      toast({
        title: "New month started",
        description: saved
          ? `${formatMonthKey(monthKey)} saved. Same expenses kept for ${formatMonthKey(nextKey)}. Financial decisions stay ongoing.`
          : `Same expenses kept for ${formatMonthKey(nextKey)}. Financial decisions stay ongoing.`,
      });
      return;
    }

    setExpenses([]);
    setMonthKey(nextKey);
    setShowMonthEnd(false);
    toast({
      title: "New month started",
      description: saved
        ? `${formatMonthKey(monthKey)} saved. Define new expenses for ${formatMonthKey(nextKey)}. Financial decisions stay ongoing.`
        : `Define new expenses for ${formatMonthKey(nextKey)}. Financial decisions stay ongoing.`,
    });
  };

  // Delete from history
  const deleteFromHistory = (id: string) => {
    setHistory((prev) => prev.filter((h) => h.id !== id));
    if (viewingEntry?.id === id) {
      setViewingEntry(null);
    }
    toast({
      title: "Deleted",
      description: "History entry removed",
    });
  };

  // Load history entry
  const loadFromHistory = (entry: ExpenseHistoryEntry) => {
    if (salary > 0 || expenses.length > 0 || receivables.length > 0) {
      const ok = window.confirm(
        "Current expense data will be replaced. Continue?"
      );
      if (!ok) return;
    }
    setSalary(entry.salary);
    setMoneySource(entry.moneySource === "pocket" ? "pocket" : "bank");
    setMonthKey(entry.monthKey || toMonthKey());
    setExpenses(JSON.parse(JSON.stringify(entry.expenses)));
    // Receivables stay ongoing — not replaced by month history
    setViewingEntry(null);
    setShowHistory(false);
    toast({
      title: "Loaded",
      description: `Expense report from ${entry.date}. Financial decisions unchanged.`,
    });
  };

  const colors = [...EXPENSE_DOT_COLORS];

  const totalUsed = expenses.reduce((sum, e) => sum + (e.hidden ? 0 : e.amount), 0);
  const totalReceivable = receivables.reduce((sum, r) => sum + r.amount, 0);
  const receivedLifetime = receivables.reduce((sum, r) => sum + receivablePaid(r), 0);
  const pendingReceivable = Math.max(0, totalReceivable - receivedLifetime);
  const pendingToReceive = receivables.reduce(
    (sum, r) => sum + (theyOweMe(r) ? receivablePending(r) : 0),
    0,
  );
  const pendingToPay = receivables.reduce(
    (sum, r) => sum + (theyOweMe(r) ? 0 : receivablePending(r)),
    0,
  );
  // Money in this month: they pay me (+), I pay them back (-).
  const receivedTotal = receivables.reduce((sum, r) => {
    const amount = receivableReceivedInMonth(r, monthKey);
    return sum + (theyOweMe(r) ? amount : -amount);
  }, 0);
  const pct = (amount: number, hidden?: boolean) => (salary > 0 && !hidden ? (amount / salary) * 100 : 0);
  const sourceLabel = moneySource === "bank" ? "Bank" : "Pocket";

  const { paidTotal, unpaidTotal } = computePaidUnpaidTotals(expenses);

  // Paid expenses leave the bank.
  // "Give now" udhar reduces Left until it is paid back.
  // "Already owed" does not reduce Left; only money received back is added.
  const cashUsed = paidTotal;
  const receivableEffect = receivables.reduce(
    (sum, r) => sum + receivableBankEffectForMonth(r, monthKey),
    0,
  );
  const available = salary - cashUsed + receivableEffect;
  const remaining = Math.max(0, available);
  const leftAfterAllPaid = leftAfterPaying(available, unpaidTotal);

  const trackedTotal = paidTotal + unpaidTotal;
  const paidPct = trackedTotal > 0 ? (paidTotal / trackedTotal) * 100 : 0;

  const addReceivable = () => {
    const amountNum = parseFloat(newReceivableAmount);
    if (!newReceivableName.trim() || isNaN(amountNum) || amountNum <= 0) return;
    if (newReceivableDirection !== "in" && newReceivableDirection !== "out") {
      toast({
        title: "Choose who owes",
        description: "Did they take from you, or did you take from them?",
        variant: "destructive",
      });
      return;
    }
    if (newReceivableOrigin !== "existing" && newReceivableOrigin !== "balance") {
      toast({
        title: "Choose a type",
        description: "Was this already before this balance, or from this balance now?",
        variant: "destructive",
      });
      return;
    }
    const id = crypto.randomUUID();
    setReceivables((prev) => [
      ...prev,
      {
        id,
        name: newReceivableName.trim(),
        amount: amountNum,
        received: false,
        direction: newReceivableDirection,
        origin: newReceivableOrigin,
        payments: [],
        priority: newReceivablePriority,
        dueDate: newReceivableDueDate.trim() || undefined,
        createdMonthKey: monthKey,
      },
    ]);
    setNewReceivableName("");
    setNewReceivableAmount("");
    setNewReceivableOrigin("");
    setNewReceivableDirection("");
    setNewReceivablePriority("normal");
    setNewReceivableDueDate("");
    setAddingReceivable(false);
    setOpenReceivableId(id);
    setPayingReceivableId(id);
  };

  const removeReceivable = (id: string) => {
    setReceivables((prev) => prev.filter((r) => r.id !== id));
    if (openReceivableId === id) setOpenReceivableId(null);
    if (payingReceivableId === id) setPayingReceivableId(null);
  };

  const patchReceivable = (
    id: string,
    patch: Partial<Pick<Receivable, "priority" | "dueDate">>,
  ) => {
    setReceivables((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addReceivablePayment = (id: string) => {
    const amountNum = parseFloat(newPaymentAmount);
    if (isNaN(amountNum) || amountNum <= 0) return;
    const target = receivables.find((r) => r.id === id);
    if (!target) return;
    const pending = receivablePending(target);
    if (pending <= 0) return;
    if (amountNum > pending) {
      toast({
        title: "Amount too high",
        description: `Only ${pending.toLocaleString()} remaining from ${target.name}`,
        variant: "destructive",
      });
      return;
    }
    setReceivables((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const payments = [
          ...(r.payments ?? []),
          {
            id: crypto.randomUUID(),
            amount: amountNum,
            date: new Date().toISOString(),
            monthKey,
          },
        ];
        const paid = payments.reduce((sum, p) => sum + p.amount, 0);
        return { ...r, payments, received: paid >= r.amount };
      })
    );
    setNewPaymentAmount("");
    setPayingReceivableId(null);
    const payingBack = target.direction === "out";
    toast({
      title: "Payment recorded",
      description: payingBack
        ? `${amountNum.toLocaleString()} taken from this month's ${sourceLabel.toLowerCase()} balance`
        : `${amountNum.toLocaleString()} added to this month's ${sourceLabel.toLowerCase()} balance`,
    });
  };

  const removeReceivablePayment = (receivableId: string, paymentId: string) => {
    setReceivables((prev) =>
      prev.map((r) => {
        if (r.id !== receivableId) return r;
        const payments = (r.payments ?? []).filter((p) => p.id !== paymentId);
        const paid = payments.reduce((sum, p) => sum + p.amount, 0);
        return { ...r, payments, received: paid >= r.amount };
      })
    );
  };

  const receiveRemaining = (id: string) => {
    setReceivables((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const pending = receivablePending(r);
        if (pending <= 0) return { ...r, received: true };
        const payments = [
          ...(r.payments ?? []),
          {
            id: crypto.randomUUID(),
            amount: pending,
            date: new Date().toISOString(),
            monthKey,
          },
        ];
        return { ...r, payments, received: true };
      })
    );
    setPayingReceivableId(null);
    const target = receivables.find((r) => r.id === id);
    const payingBack = target?.direction === "out";
    toast({
      title: payingBack ? "Fully paid" : "Fully received",
      description: payingBack
        ? `Remaining amount taken from this month's ${sourceLabel.toLowerCase()} balance`
        : `Remaining amount added to this month's ${sourceLabel.toLowerCase()} balance`,
    });
  };

  // Recompute totals bottom-up: a node with sub-expenses takes the sum of its subs
  const recomputeSub = (s: SubExpense): SubExpense => {
    if (s.subExpenses && s.subExpenses.length > 0) {
      const subs = s.subExpenses.map(recomputeSub);
      const total = subs.reduce((sum, x) => sum + (x.hidden ? 0 : x.amount), 0);
      return { ...s, subExpenses: subs, amount: total };
    }
    return s;
  };

  const recomputeExpense = (e: ExpenseItem): ExpenseItem => {
    if (e.allowSubExpenses && e.subExpenses.length > 0) {
      const subs = e.subExpenses.map(recomputeSub);
      const total = subs.reduce((sum, x) => sum + (x.hidden ? 0 : x.amount), 0);
      return { ...e, subExpenses: subs, amount: total };
    }
    return e;
  };

  // Recursively transform a sub node by id (or any of its descendants)
  const mapSubTree = (
    nodes: SubExpense[],
    targetId: string,
    transform: (n: SubExpense) => SubExpense | null,
  ): SubExpense[] => {
    const result: SubExpense[] = [];
    for (const n of nodes) {
      if (n.id === targetId) {
        const t = transform(n);
        if (t !== null) result.push(t);
      } else {
        result.push({ ...n, subExpenses: mapSubTree(n.subExpenses, targetId, transform) });
      }
    }
    return result;
  };

  const updateNodeById = (
    targetId: string,
    transform: (n: SubExpense) => SubExpense | null,
    transformExpense?: (e: ExpenseItem) => ExpenseItem | null,
  ) => {
    setExpenses((prev) => {
      const out: ExpenseItem[] = [];
      for (const e of prev) {
        if (e.id === targetId && transformExpense) {
          const t = transformExpense(e);
          if (t !== null) out.push(recomputeExpense(t));
        } else {
          const updated = { ...e, subExpenses: mapSubTree(e.subExpenses, targetId, transform) };
          out.push(recomputeExpense(updated));
        }
      }
      persistExpenseBlob({
        salary,
        moneySource,
        monthKey,
        expenses: out,
        receivables,
      });
      return out;
    });
  };

  const addExpense = () => {
    const amountNum = parseFloat(newAmount);
    if (!newName.trim() || isNaN(amountNum)) return;
    
    const allowSubExpenses = amountNum === 0;
    const color = colors[expenses.length % colors.length];
    
    setExpenses((prev) => [
      ...prev,
      { 
        id: crypto.randomUUID(), 
        name: newName.trim(), 
        amount: amountNum, 
        color,
        paid: false,
        hidden: false,
        subExpenses: [],
        allowSubExpenses
      },
    ]);
    setNewName("");
    setNewAmount("");
    setAdding(false);
  };

  const removeExpense = (id: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
  };

  // Add a sub-expense under any node (top-level expense OR nested sub) by id
  const addSubExpense = (parentId: string) => {
    const amountNum = parseFloat(newSubAmount);
    if (!newSubName.trim() || isNaN(amountNum)) return;

    const parentSub = findSubExpenseNode(expenses, parentId);
    const spentOn =
      parentSub?.dailySplit && isYmdInMonthKey(newSubSpentOn, monthKey)
        ? newSubSpentOn
        : undefined;

    const newSub: SubExpense = {
      id: crypto.randomUUID(),
      name: newSubName.trim(),
      amount: amountNum,
      paid: false,
      hidden: false,
      subExpenses: [],
      ...(spentOn ? { spentOn } : {}),
    };

    updateNodeById(
      parentId,
      // For nested sub: append as child
      (n) => ({ ...n, subExpenses: [...n.subExpenses, newSub] }),
      // For top-level expense: append and ensure allowSubExpenses
      (e) => ({ ...e, allowSubExpenses: true, subExpenses: [...e.subExpenses, newSub] }),
    );

    setNewSubName("");
    setNewSubAmount("");
    setAddingSubFor(parentId);
    requestAnimationFrame(() => subNameInputRef.current?.focus());
  };

  useEffect(() => {
    if (!addingSubFor) return;
    const frame = requestAnimationFrame(() => subNameInputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [addingSubFor]);

  useEffect(() => {
    if (!adding || !scrollToAddFormPending.current) return;
    scrollToAddFormPending.current = false;
    const timer = window.setTimeout(() => {
      addExpenseFormRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      newExpenseNameRef.current?.focus({ preventScroll: true });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [adding]);

  // Remove any node by id (sub at any depth)
  const removeNode = (id: string) => {
    updateNodeById(id, () => null, () => null);
  };

  // Update amount on any leaf node
  const updateNodeAmount = (id: string, newAmount: number) => {
    updateNodeById(
      id,
      (n) => (n.subExpenses.length === 0 ? { ...n, amount: newAmount } : n),
      (e) => (!e.allowSubExpenses ? { ...e, amount: newAmount } : e),
    );
  };

  // Toggle paid status on any node
  const togglePaid = (id: string) => {
    updateNodeById(
      id,
      (n) => ({ ...n, paid: !n.paid }),
      (e) => ({ ...e, paid: !e.paid }),
    );
  };

  // Toggle hidden (ghost) status on any node
  const toggleHidden = (id: string) => {
    updateNodeById(
      id,
      (n) => ({ ...n, hidden: !n.hidden }),
      (e) => ({ ...e, hidden: !e.hidden }),
    );
  };

  const toggleDailySplit = (id: string) => {
    const today = todayYmdForMonth(monthKey);
    updateNodeById(id, (n) => {
      const enabling = !n.dailySplit;
      if (!enabling) return { ...n, dailySplit: false };
      const subExpenses = n.subExpenses.map((c) => {
        if (c.subExpenses.length > 0 || c.amount === 0) return c;
        return c.spentOn && isYmdInMonthKey(c.spentOn, monthKey)
          ? c
          : { ...c, spentOn: today };
      });
      return { ...n, dailySplit: true, subExpenses };
    });
  };

  const patchSubSpentOn = (id: string, ymd: string) => {
    if (!isYmdInMonthKey(ymd, monthKey)) return;
    updateNodeById(id, (n) => ({ ...n, spentOn: ymd }));
  };

  // Export to PDF (current month or a saved history entry)
  const exportToPDF = (historySnapshot?: ExpenseHistoryEntry) => {
    const reportSalary = historySnapshot?.salary ?? salary;
    const reportMoneySource = historySnapshot?.moneySource ?? moneySource;
    const reportMonthKey = historySnapshot?.monthKey ?? monthKey;
    const reportExpenses = historySnapshot?.expenses ?? expenses;
    const reportReceivables = historySnapshot?.receivables ?? receivables;
    const reportSourceLabel = reportMoneySource === "pocket" ? "Pocket" : "Bank";
    const { paidTotal: reportPaidTotal, unpaidTotal: reportUnpaidTotal } =
      computePaidUnpaidTotals(reportExpenses);
    const reportTotalUsed = reportExpenses.reduce(
      (sum, e) => sum + (e.hidden ? 0 : e.amount),
      0,
    );
    const reportCashUsed = reportPaidTotal;
    const reportReceivableEffect = reportReceivables.reduce(
      (sum, r) => sum + receivableBankEffectForMonth(r, reportMonthKey),
      0,
    );
    const reportAvailable = reportSalary - reportCashUsed + reportReceivableEffect;
    const reportRemaining = Math.max(0, reportAvailable);
    const reportTrackedTotal = reportPaidTotal + reportUnpaidTotal;
    const reportPaidPct =
      reportTrackedTotal > 0 ? (reportPaidTotal / reportTrackedTotal) * 100 : 0;
    const reportPct = (amount: number, hidden?: boolean) =>
      reportSalary > 0 && !hidden ? (amount / reportSalary) * 100 : 0;
    const reportTotalReceivable = reportReceivables.reduce((sum, r) => sum + r.amount, 0);
    const reportReceivedTotal = reportReceivables.reduce((sum, r) => {
      const amount = receivableReceivedInMonth(r, reportMonthKey);
      return sum + (theyOweMe(r) ? amount : -amount);
    }, 0);
    const reportReceivedLifetime = reportReceivables.reduce(
      (sum, r) => sum + receivablePaid(r),
      0,
    );
    const reportPendingReceivable = Math.max(0, reportTotalReceivable - reportReceivedLifetime);

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const now = new Date();
    const dateStr = now.toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const timeStr = now.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });

    // Colors
    const primaryColor: [number, number, number] = [20, 184, 166]; // Teal
    const darkColor: [number, number, number] = [30, 41, 59]; // Slate-800
    const grayColor: [number, number, number] = [100, 116, 139]; // Slate-500
    const lightBg: [number, number, number] = [241, 245, 249]; // Slate-100
    const successColor: [number, number, number] = [34, 197, 94]; // Green-500
    const warningColor: [number, number, number] = [234, 179, 8]; // Yellow-500
    const dangerColor: [number, number, number] = [239, 68, 68]; // Red-500
    const subtleBg: [number, number, number] = [248, 250, 252]; // Slate-50

    let y = 0;

    // Header Banner
    doc.setFillColor(...primaryColor);
    doc.rect(0, 0, pageWidth, 45, "F");

    // Header Text
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.setFont("helvetica", "bold");
    const archiveTitle = historySnapshot ? formatMonthKey(reportMonthKey) : null;
    doc.text(
      historySnapshot ? `EXPENSE REPORT · ${archiveTitle}` : "EXPENSE REPORT",
      pageWidth / 2,
      22,
      { align: "center" },
    );

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    const subline = historySnapshot
      ? `${historySnapshot.date} · exported ${dateStr} ${timeStr}`
      : `Generated on ${dateStr} at ${timeStr}`;
    doc.text(subline, pageWidth / 2, 35, { align: "center" });

    y = 60;

    // Summary Cards Section
    doc.setTextColor(...darkColor);
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("Financial Overview", 20, y);
    y += 12;

    // Draw summary cards (2x2 grid)
    const cardWidth = (pageWidth - 50) / 2;
    const cardHeight = 28;
    let cardY = y;

    const drawCard = (
      x: number,
      cy: number,
      label: string,
      value: string,
      valueColor: [number, number, number],
    ) => {
      doc.setFillColor(...lightBg);
      doc.roundedRect(x, cy, cardWidth, cardHeight, 3, 3, "F");
      doc.setFontSize(8);
      doc.setTextColor(...grayColor);
      doc.setFont("helvetica", "normal");
      doc.text(label, x + cardWidth / 2, cy + 10, { align: "center" });
      doc.setFontSize(13);
      doc.setTextColor(...valueColor);
      doc.setFont("helvetica", "bold");
      doc.text(value, x + cardWidth / 2, cy + 22, { align: "center" });
    };

    const expensePercent =
      reportSalary > 0 ? Math.round((reportCashUsed / reportSalary) * 100) : 0;
    const remainingPercent =
      reportSalary > 0 ? Math.round((reportRemaining / reportSalary) * 100) : 0;
    const paidPctRound = Math.round(reportPaidPct);

    drawCard(
      20,
      cardY,
      `${reportSourceLabel.toUpperCase()} START`,
      `$${reportSalary.toLocaleString()}`,
      darkColor,
    );
    drawCard(
      30 + cardWidth,
      cardY,
      "PAID (USED)",
      `$${reportCashUsed.toLocaleString()} (${expensePercent}%)`,
      warningColor,
    );
    cardY += cardHeight + 5;
    drawCard(
      20,
      cardY,
      `LEFT IN ${reportSourceLabel.toUpperCase()}`,
      `$${reportRemaining.toLocaleString()} (${remainingPercent}%)`,
      reportRemaining >= 0 ? successColor : dangerColor,
    );
    drawCard(
      30 + cardWidth,
      cardY,
      `STILL TO PAY (${paidPctRound}% paid)`,
      `$${reportUnpaidTotal.toLocaleString()}`,
      warningColor,
    );

    y = cardY + cardHeight + 15;

    // Divider
    doc.setDrawColor(...primaryColor);
    doc.setLineWidth(0.5);
    doc.line(20, y, pageWidth - 20, y);
    y += 12;

    // Expenses Breakdown Section
    doc.setTextColor(...darkColor);
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("Expenses Breakdown", 20, y);
    y += 10;

    // Table Header
    doc.setFillColor(...primaryColor);
    doc.rect(20, y, pageWidth - 40, 9, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text("Item", 25, y + 6);
    doc.text("Status", pageWidth - 75, y + 6, { align: "right" });
    doc.text("Amount", pageWidth - 42, y + 6, { align: "right" });
    doc.text("Share", pageWidth - 23, y + 6, { align: "right" });
    y += 12;

    const ensureSpace = (needed: number) => {
      if (y + needed > pageHeight - 25) {
        doc.addPage();
        y = 20;
      }
    };

    // Recursive renderer for sub-expenses (any depth)
    const renderSub = (sub: SubExpense, depth: number) => {
      ensureSpace(7);
      const hasChildren = sub.subExpenses.length > 0;
      const isLeafPositive = !hasChildren && sub.amount > 0;
      const indentX = 25 + depth * 6;

      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...grayColor);

      // Tree connector + name
      const prefix = depth > 0 ? "└ " : "";
      const nameMaxWidth = pageWidth - 80 - depth * 6;
      const nameLines = doc.splitTextToSize(`${prefix}${sub.name || "(unnamed)"}`, nameMaxWidth);
      doc.text(nameLines, indentX, y);

      // Status
      if (isLeafPositive) {
        if (sub.paid) {
          doc.setTextColor(...successColor);
          doc.setFont("helvetica", "bold");
          doc.text("PAID", pageWidth - 75, y, { align: "right" });
        } else {
          doc.setTextColor(...warningColor);
          doc.setFont("helvetica", "bold");
          doc.text("UNPAID", pageWidth - 75, y, { align: "right" });
        }
      } else if (hasChildren) {
        doc.setTextColor(...grayColor);
        doc.setFont("helvetica", "italic");
        doc.text("group", pageWidth - 75, y, { align: "right" });
      }

      // Amount
      doc.setFont("helvetica", "normal");
      const amtColor: [number, number, number] = sub.amount < 0 ? dangerColor : darkColor;
      doc.setTextColor(...amtColor);
      const amtStr = sub.amount < 0 ? `-$${Math.abs(sub.amount).toLocaleString()}` : `$${sub.amount.toLocaleString()}`;
      doc.text(amtStr, pageWidth - 42, y, { align: "right" });

      // Share (relative to total budget)
      doc.setTextColor(...primaryColor);
      doc.text(`${Math.round(reportPct(sub.amount))}%`, pageWidth - 23, y, { align: "right" });

      y += Math.max(6, nameLines.length * 5);

      if (hasChildren) {
        sub.subExpenses.forEach((c) => renderSub(c, depth + 1));
      }
    };

    // Top-level expense rows
    reportExpenses.forEach((expense, idx) => {
      ensureSpace(10);
      const hasChildren = expense.allowSubExpenses && expense.subExpenses.length > 0;
      const isLeafPositive = !hasChildren && expense.amount > 0;

      // Row background (alternating)
      if (idx % 2 === 0) {
        doc.setFillColor(...subtleBg);
        doc.rect(20, y - 5, pageWidth - 40, 9, "F");
      }

      doc.setTextColor(...darkColor);
      doc.setFontSize(10);
      doc.setFont("helvetica", "bold");
      const nameLines = doc.splitTextToSize(expense.name || "(unnamed)", pageWidth - 90);
      doc.text(nameLines, 25, y);

      // Status badge
      if (isLeafPositive) {
        if (expense.paid) {
          doc.setTextColor(...successColor);
          doc.text("PAID", pageWidth - 75, y, { align: "right" });
        } else {
          doc.setTextColor(...warningColor);
          doc.text("UNPAID", pageWidth - 75, y, { align: "right" });
        }
      } else if (hasChildren) {
        doc.setTextColor(...grayColor);
        doc.setFont("helvetica", "italic");
        doc.text("group", pageWidth - 75, y, { align: "right" });
        doc.setFont("helvetica", "bold");
      }

      // Amount
      const amtColor: [number, number, number] = expense.amount < 0 ? dangerColor : darkColor;
      doc.setTextColor(...amtColor);
      const amtStr = expense.amount < 0 ? `-$${Math.abs(expense.amount).toLocaleString()}` : `$${expense.amount.toLocaleString()}`;
      doc.text(amtStr, pageWidth - 42, y, { align: "right" });

      // Share
      doc.setTextColor(...primaryColor);
      doc.text(`${Math.round(reportPct(expense.amount))}%`, pageWidth - 23, y, { align: "right" });

      y += Math.max(7, nameLines.length * 5);

      // Sub-expenses (recursive)
      if (hasChildren) {
        expense.subExpenses.forEach((sub) => renderSub(sub, 1));
      }
      y += 3;
    });

    // Totals summary band
    ensureSpace(40);
    y += 4;
    doc.setDrawColor(...primaryColor);
    doc.setLineWidth(0.5);
    doc.line(20, y, pageWidth - 20, y);
    y += 8;

    doc.setFillColor(...lightBg);
    doc.roundedRect(20, y, pageWidth - 40, 28, 3, 3, "F");
    doc.setFontSize(10);
    doc.setTextColor(...darkColor);
    doc.setFont("helvetica", "bold");
    doc.text("Summary", 25, y + 8);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...grayColor);
    doc.text(
      `Planned: $${reportTotalUsed.toLocaleString()} · Paid from ${reportSourceLabel}: $${reportCashUsed.toLocaleString()}`,
      25,
      y + 16,
    );
    doc.setTextColor(...successColor);
    doc.text(`Paid: $${reportPaidTotal.toLocaleString()}`, 25, y + 23);
    doc.setTextColor(...warningColor);
    doc.text(`Still to pay: $${reportUnpaidTotal.toLocaleString()}`, 70, y + 23);
    const remColor = reportRemaining >= 0 ? successColor : dangerColor;
    doc.setTextColor(...remColor);
    doc.setFont("helvetica", "bold");
    doc.text(
      `${reportSourceLabel} left: $${reportRemaining.toLocaleString()}`,
      pageWidth - 25,
      y + 16,
      { align: "right" },
    );
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...grayColor);
    doc.text(`${paidPctRound}% paid of tracked`, pageWidth - 25, y + 23, { align: "right" });
    y += 32;

    // Money to Receive section
    if (reportReceivables.length > 0) {
      ensureSpace(40);
      doc.setTextColor(...darkColor);
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.text("Financial decision", 20, y);
      y += 10;

      doc.setFillColor(...primaryColor);
      doc.rect(20, y, pageWidth - 40, 9, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.text("Person", 25, y + 6);
      doc.text("Status", pageWidth - 75, y + 6, { align: "right" });
      doc.text("Amount", pageWidth - 25, y + 6, { align: "right" });
      y += 12;

      reportReceivables.forEach((r) => {
        const paid = receivablePaid(r);
        const pending = receivablePending(r);
        const fullyReceived = pending <= 0;
        ensureSpace(14);
        doc.setTextColor(...darkColor);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.text(r.name, 25, y);
        doc.setTextColor(...(fullyReceived ? successColor : warningColor));
        doc.setFont("helvetica", "bold");
        doc.text(
          fullyReceived ? (theyOweMe(r) ? "RECEIVED" : "PAID") : (theyOweMe(r) ? "TO RECEIVE" : "TO PAY"),
          pageWidth - 75,
          y,
          { align: "right" },
        );
        doc.setTextColor(...(fullyReceived ? successColor : darkColor));
        doc.setFont("helvetica", "normal");
        doc.text(`$${r.amount.toLocaleString()}`, pageWidth - 25, y, { align: "right" });
        y += 5;
        doc.setFontSize(8);
        doc.setTextColor(...grayColor);
        doc.text(`Received $${paid.toLocaleString()}  ·  Left $${pending.toLocaleString()}`, 25, y);
        y += 5;
        (r.payments ?? [])
          .filter((p) => !historySnapshot || p.monthKey === reportMonthKey)
          .forEach((p) => {
          ensureSpace(5);
          const dateLabel = p.date
            ? new Date(p.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
            : "";
          doc.text(`- ${dateLabel}  $${p.amount.toLocaleString()}`.trim(), 30, y);
          y += 4;
        });
        y += 2;
      });

      y += 4;
      doc.setFillColor(...lightBg);
      doc.roundedRect(20, y, pageWidth - 40, 20, 3, 3, "F");
      doc.setTextColor(...darkColor);
      doc.setFont("helvetica", "bold");
      doc.text("Total", 25, y + 8);
      doc.text(`$${reportTotalReceivable.toLocaleString()}`, pageWidth - 25, y + 8, { align: "right" });
      doc.setTextColor(...successColor);
      doc.setFont("helvetica", "normal");
      doc.text(
        `This month: $${reportReceivedTotal.toLocaleString()}`,
        25,
        y + 15,
      );
      doc.setTextColor(...warningColor);
      doc.text(
        `Pending: $${reportPendingReceivable.toLocaleString()}`,
        pageWidth - 25,
        y + 15,
        { align: "right" },
      );
      y += 26;
    }

    // Footer
    y = pageHeight - 20;
    doc.setDrawColor(...lightBg);
    doc.setLineWidth(0.3);
    doc.line(20, y - 10, pageWidth - 20, y - 10);
    doc.setTextColor(...grayColor);
    doc.setFontSize(8);
    doc.setFont("helvetica", "italic");
    doc.text("Generated by Expense Calculator • Daily Planning", pageWidth / 2, y, { align: "center" });

    // Save the PDF
    const fileName = historySnapshot
      ? `expense-report-${reportMonthKey}.pdf`
      : `expense-report-${now.toISOString().split("T")[0]}.pdf`;
    doc.save(fileName);

    toast({
      title: "PDF Exported",
      description: historySnapshot
        ? `${formatMonthKey(reportMonthKey)} saved as ${fileName}`
        : `Report saved as ${fileName}`,
    });
  };

  let offset = 0;

  return (
    <>
      <Card className="w-full min-w-0 max-w-full overflow-x-clip">
      <CardHeader className="pb-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-xl">Expense Calculator</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="w-fit gap-1.5 font-normal">
              <CalendarDays className="h-3.5 w-3.5" />
              {formatMonthKey(monthKey)}
            </Badge>
            {user && cloudPushed && (
              <Badge variant="outline" className="w-fit gap-1 font-normal text-emerald-600 border-emerald-500/40">
                <Cloud className="h-3.5 w-3.5" />
                Saved to cloud
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="min-w-0 space-y-6">
        {/* History Panel */}
        {showHistory && (
          <div className="border rounded-lg p-4 bg-muted/30 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold flex items-center gap-2">
                <Clock className="h-4 w-4" />
                Expense History
              </h3>
              <Button variant="ghost" size="icon" onClick={() => setShowHistory(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            
            {history.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                No closed months yet. Finish a month with Month end to archive it here.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {history.map((entry) => (
                  <div 
                    key={entry.id} 
                    className={`flex flex-col gap-2 p-3 rounded-md border cursor-pointer transition-colors sm:flex-row sm:items-center sm:justify-between ${
                      viewingEntry?.id === entry.id ? "bg-primary/10 border-primary" : "hover:bg-muted"
                    }`}
                    onClick={() => setViewingEntry(viewingEntry?.id === entry.id ? null : entry)}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-sm">{entry.date}</div>
                      <div className="text-xs text-muted-foreground">
                        {entry.monthKey ? `${formatMonthKey(entry.monthKey)} · ` : ""}
                        Budget: {entry.salary.toLocaleString()} | Expenses: {entry.totalExpenses.toLocaleString()} | Balance: {entry.remaining.toLocaleString()}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 gap-1.5 text-xs border-red-300 text-red-600 hover:bg-red-50"
                        onClick={(e) => {
                          e.stopPropagation();
                          exportToPDF(entry);
                        }}
                      >
                        <FileDown className="h-3 w-3" />
                        PDF
                      </Button>
                      <Button 
                        variant="outline" 
                        size="sm"
                        className="h-7 gap-1.5 text-xs border-blue-300 text-blue-600 hover:bg-blue-50"
                        onClick={(e) => { e.stopPropagation(); loadFromHistory(entry); }}
                      >
                        <RotateCcw className="h-3 w-3" />
                        Load
                      </Button>
                      <Button 
                        variant="outline" 
                        size="sm"
                        className="h-7 w-7 p-0 border-red-300 text-red-500 hover:bg-red-50"
                        onClick={(e) => { e.stopPropagation(); deleteFromHistory(entry.id); }}
                      >
                        <Trash className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            
            {viewingEntry && (
              <div className="border-t pt-3 mt-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-medium text-sm">Preview: {viewingEntry.date}</h4>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1.5 text-xs"
                    onClick={() => exportToPDF(viewingEntry)}
                  >
                    <FileDown className="h-3 w-3" />
                    Download PDF
                  </Button>
                </div>
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div className="bg-background p-2 rounded text-center">
                    <div className="text-muted-foreground text-xs">Budget</div>
                    <div className="font-semibold">{viewingEntry.salary.toLocaleString()}</div>
                  </div>
                  <div className="bg-background p-2 rounded text-center">
                    <div className="text-muted-foreground text-xs">Expenses</div>
                    <div className="font-semibold">{viewingEntry.totalExpenses.toLocaleString()}</div>
                  </div>
                  <div className="bg-background p-2 rounded text-center">
                    <div className="text-muted-foreground text-xs">Balance</div>
                    <div className="font-semibold">{viewingEntry.remaining.toLocaleString()}</div>
                  </div>
                </div>
                <div className="space-y-1">
                  {viewingEntry.expenses.map((e) => (
                    <div key={e.id} className="flex items-center justify-between text-sm bg-background p-2 rounded">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${e.color}`} />
                        <span>{e.name}</span>
                      </div>
                      <span className="font-medium">{e.amount.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 space-y-2">
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="number"
                  value={salary ? salary : ""}
                  onChange={(e) => setSalary(parseFloat(e.target.value) || 0)}
                  placeholder="Enter amount"
                  className="h-9 w-full min-w-0 max-w-[200px] flex-1"
                />
                <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                  <Button
                    variant="ghost"
                    onClick={() => setShowHistory(!showHistory)}
                    className={`h-9 px-2 border-0 ${showHistory
                      ? "bg-primary text-primary-foreground hover:bg-primary/90"
                      : "text-purple-600 hover:bg-purple-50 hover:text-purple-700"
                    }`}
                    size="sm"
                    title="History"
                    aria-label="History"
                  >
                    <Clock className="h-4 w-4" />
                    {history.length > 0 && (
                      <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-xs">
                        {history.length}
                      </Badge>
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => exportToPDF()}
                    className="h-9 w-9 p-0 border-0 text-red-600 hover:bg-red-50 hover:text-red-700"
                    size="sm"
                    title="Export PDF"
                    aria-label="Export PDF"
                  >
                    <FileDown className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">Is this amount in</span>
                <ToggleGroup
                  type="single"
                  value={moneySource}
                  onValueChange={(v) => {
                    if (v === "bank" || v === "pocket") {
                      setMoneySource(v);
                      if (v === "pocket") setShowMonthEnd(false);
                    }
                  }}
                  variant="outline"
                  size="sm"
                  className="max-w-full flex-wrap justify-start"
                >
                  <ToggleGroupItem value="bank" aria-label="Bank" className="gap-1.5 px-3">
                    <Landmark className="h-3.5 w-3.5" />
                    Bank
                  </ToggleGroupItem>
                  <ToggleGroupItem value="pocket" aria-label="Pocket" className="gap-1.5 px-3">
                    <HandCoins className="h-3.5 w-3.5" />
                    Pocket
                  </ToggleGroupItem>
                </ToggleGroup>
                <span className="text-xs text-muted-foreground">?</span>
              </div>
            </div>

            <div className="relative h-3 w-full rounded-full bg-muted overflow-hidden">
              {expenses.filter(e => !e.hidden).map((e) => {
                const width = Math.max(0, Math.min(100 - offset, pct(e.amount, e.hidden)));
                const segment = (
                  <div
                    key={e.id}
                    className={`${e.color} absolute h-full ${e.hidden ? "opacity-40 grayscale" : ""}`}
                    style={{ left: `${offset}%`, width: `${width}%` }}
                  />
                );
                offset += width;
                return segment;
              })}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {expenses.filter(e => !e.hidden).map((e) => (
                <div key={e.id} className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${e.color}`} />
                  <Badge variant="outline">
                    {e.name} · {e.amount.toLocaleString()} ({Math.round(pct(e.amount, e.hidden))}%)
                  </Badge>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-2 rounded-lg border bg-muted/20 p-3 sticky top-3 self-start z-10">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Left in {sourceLabel}</span>
              <span className={`font-semibold transition-colors ${remaining > 0 ? "text-emerald-500" : available < 0 ? "text-red-500" : ""}`}>
                {remaining.toLocaleString()}
              </span>
            </div>
            {unpaidTotal > 0 && (
              <div className="space-y-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-amber-600 dark:text-amber-300">Still to pay</span>
                  <span className="font-semibold text-amber-600 dark:text-amber-200">
                    {unpaidTotal.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-amber-500/20 pt-1">
                  <span className="text-sm font-medium text-emerald-600 dark:text-emerald-400">After pay</span>
                  <span
                    className={`font-semibold ${
                      leftAfterAllPaid >= 0 ? "text-emerald-600 dark:text-emerald-300" : "text-red-500"
                    }`}
                  >
                    {leftAfterAllPaid >= 0
                      ? leftAfterAllPaid.toLocaleString()
                      : `−${Math.abs(leftAfterAllPaid).toLocaleString()}`}
                  </span>
                </div>
                <p className="text-[10px] leading-tight text-muted-foreground">
                  Savings in {sourceLabel.toLowerCase()} when every bill is marked paid
                </p>
              </div>
            )}
            {receivedTotal !== 0 && (
              <div className={`flex items-center justify-between text-xs ${receivedTotal > 0 ? "text-emerald-400" : "text-amber-400"}`}>
                <span>{receivedTotal > 0 ? "Received this month" : "Paid back this month"}</span>
                <span>{receivedTotal > 0 ? "+" : ""}{receivedTotal.toLocaleString()}</span>
              </div>
            )}
            {available < 0 && (
              <div className="flex items-center justify-between rounded-md border border-red-500/30 bg-red-500/10 px-2 py-1">
                <span className="text-sm font-medium text-red-500">Overspent</span>
                <span className="font-semibold text-red-500">
                  -{Math.abs(available).toLocaleString()}
                </span>
              </div>
            )}
            {receivables.length > 0 && (
              <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-emerald-500">To receive</span>
                  <span className="font-semibold text-emerald-500">{pendingToReceive.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-amber-500">To pay</span>
                  <span className="font-semibold text-amber-500">{pendingToPay.toLocaleString()}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {adding && (
          <div
            ref={addExpenseFormRef}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 scroll-mt-24"
          >
            <Input
              ref={newExpenseNameRef}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => submitOnEnter(e, addExpense)}
              placeholder="Expense name (e.g., Groceries)"
            />
            <Input
              type="number"
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              onKeyDown={(e) => submitOnEnter(e, addExpense)}
              placeholder="Amount (0 for sub-expenses)"
            />
            <Button type="button" onClick={addExpense}>Add</Button>
          </div>
        )}

        <div className="space-y-2">
          {expenses.map((e) => {
            const hasSubs = e.allowSubExpenses;
            const isPlus = !hasSubs && e.amount > 0;
            const canAddSub = hasSubs; // only when added with amount 0
            const stillToPay = unpaidForExpense(e);
            return (
            <div
              key={e.id}
              className={`rounded-md border p-3 space-y-3 transition-colors ${
                e.hidden
                  ? "opacity-40 grayscale border-dashed border-border/30"
                  : expenseCardTint(e.color)
              } ${
                isPlus && !e.hidden ? "cursor-pointer hover:brightness-[1.03]" : ""
              } ${e.paid && isPlus && !e.hidden ? "!bg-emerald-500/10 !border-emerald-500/35" : ""}`}
              onClick={(ev) => {
                if (!isPlus) return;
                // ignore clicks on inputs/buttons
                const target = ev.target as HTMLElement;
                if (target.closest("input,button,a")) return;
                togglePaid(e.id);
              }}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 flex-1 items-start gap-2 sm:gap-3">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 shrink-0 text-muted-foreground"
                    title={e.hidden ? "Include in calculations" : "Hide from calculations"}
                    onClick={(ev) => { ev.stopPropagation(); toggleHidden(e.id); }}
                  >
                    {e.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </Button>
                  {isPlus && (
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        e.paid
                          ? "border-emerald-500 bg-emerald-500 text-white"
                          : "border-amber-500/50 text-amber-600"
                      }`}
                      title={e.paid ? "Paid — click to undo" : "Unpaid — click to mark paid"}
                    >
                      {e.paid ? <Check className="h-3 w-3" /> : <span className="text-[10px] font-bold">!</span>}
                    </span>
                  )}
                  <span className={`h-3 w-3 rounded-full ${e.color} shrink-0 mt-1`} />
                  <div className="min-w-0 flex-1">
                    <div className={`font-medium text-sm break-words ${e.paid && isPlus ? "line-through text-muted-foreground" : ""}`}>
                      {e.name}
                    </div>
                    {hasSubs && e.subExpenses.length > 0 && stillToPay > 0 && (
                      <div className="text-xs font-medium text-amber-600 dark:text-amber-300 mt-0.5">
                        Still to pay {stillToPay.toLocaleString()}
                      </div>
                    )}
                    {hasSubs && e.subExpenses.length > 0 && stillToPay === 0 && !e.hidden && (
                      <div className="text-xs font-medium text-emerald-500 mt-0.5">
                        Paid
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 self-end sm:self-auto">
                  <div className="text-xs text-muted-foreground">{Math.round(pct(e.amount, e.hidden))}%</div>
                  {hasSubs ? (
                    <div className="text-sm font-semibold tabular-nums">
                      {(e.hidden ? fullExpenseTreeAmount(e) : e.amount).toLocaleString()}
                    </div>
                  ) : (
                    <Input
                      type="number"
                      value={e.amount === 0 ? "" : e.amount}
                      onChange={(ev) => updateNodeAmount(e.id, parseFloat(ev.target.value) || 0)}
                      onClick={(ev) => ev.stopPropagation()}
                      className="h-8 w-full max-w-[5.5rem] text-right font-semibold"
                    />
                  )}
                  <Button variant="ghost" size="icon" onClick={(ev) => { ev.stopPropagation(); removeExpense(e.id); }}>
                    <Trash className="h-4 w-4" />
                  </Button>
                </div>
              </div>

                {(canAddSub || e.subExpenses.length > 0) && (
                  <div className="space-y-2 pl-2 sm:pl-6" onClick={(ev) => ev.stopPropagation()}>
                    {e.subExpenses.map((sub) => (
                      <SubExpenseRow
                        key={sub.id}
                        node={sub}
                        depth={1}
                        monthKey={monthKey}
                        ancestorHidden={Boolean(e.hidden)}
                        addingSubFor={addingSubFor}
                        setAddingSubFor={setAddingSubFor}
                        newSubName={newSubName}
                        setNewSubName={setNewSubName}
                        newSubAmount={newSubAmount}
                        setNewSubAmount={setNewSubAmount}
                        newSubSpentOn={newSubSpentOn}
                        setNewSubSpentOn={setNewSubSpentOn}
                        onAddSub={addSubExpense}
                        onRemove={removeNode}
                        onUpdateAmount={updateNodeAmount}
                        onTogglePaid={togglePaid}
                        onToggleHidden={toggleHidden}
                        onToggleDailySplit={toggleDailySplit}
                        onPatchSpentOn={patchSubSpentOn}
                        subNameInputRef={subNameInputRef}
                      />
                    ))}

                    {canAddSub && (
                      addingSubFor === e.id ? (
                        <div className="flex flex-col sm:flex-row gap-2 mt-2">
                          <Input
                            ref={subNameInputRef}
                            className="h-9 text-sm flex-1 min-w-0"
                            value={newSubName}
                            onChange={(ev) => setNewSubName(ev.target.value)}
                            onKeyDown={(ev) => submitOnEnter(ev, () => addSubExpense(e.id))}
                            placeholder="Item name"
                          />
                          <div className="flex flex-wrap gap-2">
                            <Input
                              className="h-9 min-w-0 flex-1 text-sm sm:w-28"
                              type="number"
                              value={newSubAmount}
                              onChange={(ev) => setNewSubAmount(ev.target.value)}
                              onKeyDown={(ev) => submitOnEnter(ev, () => addSubExpense(e.id))}
                              placeholder="Amount (- ok)"
                            />
                            <Button type="button" size="sm" className="h-9" onClick={() => addSubExpense(e.id)}>Add</Button>
                            <Button size="sm" className="h-9" variant="ghost" onClick={() => setAddingSubFor(null)}>Cancel</Button>
                          </div>
                        </div>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          type="button"
                          className="mt-1 h-8 gap-1.5 border-dashed bg-background/60 text-sm font-medium text-foreground/90 hover:bg-muted/40"
                          onClick={() => {
                            setAddingSubFor(e.id);
                            setNewSubName("");
                            setNewSubAmount("");
                          }}
                        >
                          <PlusCircle className="h-4 w-4 text-primary" />
                          Add sub-expense
                        </Button>
                      )
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <Dialog open={showFinancial} onOpenChange={setShowFinancial}>
          <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-hidden !flex !flex-col">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-emerald-500" />
                Financial decision
              </DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setNewReceivableDirection("out");
                  setNewReceivableName("");
                  setNewReceivableAmount("");
                  setNewReceivableOrigin("");
                  setAddingReceivable(true);
                }}
                className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-left transition-colors hover:bg-amber-500/10"
              >
                <h4 className="flex items-center gap-2 text-base font-semibold text-amber-200">
                  <ArrowDownLeft className="h-5 w-5 shrink-0 text-amber-400" aria-hidden />
                  Add · I Borrowed
                </h4>
                <div className="mt-1 text-xs text-muted-foreground">I took money from someone</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewReceivableDirection("in");
                  setNewReceivableName("");
                  setNewReceivableAmount("");
                  setNewReceivableOrigin("");
                  setAddingReceivable(true);
                }}
                className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-left transition-colors hover:bg-emerald-500/10"
              >
                <h4 className="flex items-center gap-2 text-base font-semibold text-emerald-200">
                  <ArrowUpRight className="h-5 w-5 shrink-0 text-emerald-400" aria-hidden />
                  Add · To Collect
                </h4>
                <div className="mt-1 text-xs text-muted-foreground">They took money from me</div>
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
              <div className="text-xs text-muted-foreground text-right">
                {pendingToReceive.toLocaleString()} to receive
                {" · "}
                {pendingToPay.toLocaleString()} to pay
              </div>

          {addingReceivable ? (
            <div className="space-y-2 rounded-lg border p-3">
              <p className="text-sm font-medium">
                {newReceivableDirection === "out" ? "New record: I Borrowed" : "New record: To Collect"}
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <Input
                  value={newReceivableName}
                  onChange={(e) => setNewReceivableName(e.target.value)}
                  onKeyDown={(e) => submitOnEnter(e, addReceivable)}
                  placeholder="Person name"
                />
                <Input
                  type="number"
                  value={newReceivableAmount}
                  onChange={(e) => setNewReceivableAmount(e.target.value)}
                  onKeyDown={(e) => submitOnEnter(e, addReceivable)}
                  placeholder="Amount"
                  className="sm:w-32"
                />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">
                  Was this already before this balance, or from this balance now?
                </p>
                <ToggleGroup
                  type="single"
                  value={newReceivableOrigin}
                  onValueChange={(v) => {
                    if (v === "existing" || v === "balance") setNewReceivableOrigin(v);
                  }}
                  variant="outline"
                  size="sm"
                  className="justify-start flex-wrap"
                >
                  <ToggleGroupItem value="existing" className="px-3 text-xs">
                    Already, before this balance
                  </ToggleGroupItem>
                  <ToggleGroupItem value="balance" className="px-3 text-xs">
                    From this balance now
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Priority</p>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm"
                    value={newReceivablePriority}
                    onChange={(e) => setNewReceivablePriority(e.target.value as ReceivablePriority)}
                  >
                    <option value="urgent">Urgent — need it ASAP</option>
                    <option value="high">High</option>
                    <option value="normal">Normal</option>
                    <option value="low">Low — can wait</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <CalendarClock className="h-3.5 w-3.5" />
                    {newReceivableDirection === "out" ? "Pay back by" : "Collect by"} (optional)
                  </p>
                  <Input
                    type="date"
                    value={newReceivableDueDate}
                    onChange={(e) => setNewReceivableDueDate(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button type="button" onClick={addReceivable}>Add</Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setAddingReceivable(false);
                    setNewReceivableOrigin("");
                    setNewReceivableDirection("");
                    setNewReceivablePriority("normal");
                    setNewReceivableDueDate("");
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}

          {receivables.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-2">
              No decisions yet. Add someone who took from you, or someone you took from.
            </p>
          ) : (
            <div className="space-y-2">
              {sortReceivablesByUrgency(receivables).map((r) => {
                const paid = receivablePaid(r);
                const pending = receivablePending(r);
                const fullyReceived = pending <= 0;
                const isOpen = openReceivableId === r.id;
                const priority = normalizePriority(r.priority);
                const due = dueDateStatus(r.dueDate);
                return (
                <div
                  key={r.id}
                  className={`rounded-md border p-2 space-y-2 transition-colors ${
                    fullyReceived
                      ? "bg-emerald-500/5 border-emerald-500/30"
                      : due?.overdue
                        ? "border-red-500/40 bg-red-500/5 hover:bg-red-500/10"
                        : "hover:bg-muted/40"
                  }`}
                >
                  <div
                    className="flex cursor-pointer flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                    onClick={() => {
                      if (isOpen) {
                        setOpenReceivableId(null);
                        if (payingReceivableId === r.id) {
                          setPayingReceivableId(null);
                          setNewPaymentAmount("");
                        }
                      } else {
                        setOpenReceivableId(r.id);
                      }
                    }}
                  >
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                      <ChevronDown
                        className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${
                          isOpen ? "" : "rotate-[-90deg]"
                        }`}
                      />
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          fullyReceived ? "bg-emerald-500" : "bg-amber-500"
                        }`}
                      />
                      <span
                        className={`text-sm break-words min-w-0 ${
                          fullyReceived ? "line-through text-muted-foreground" : ""
                        }`}
                      >
                        {r.name}
                      </span>
                      {!fullyReceived && (
                        <span
                          className={`inline-flex shrink-0 items-center gap-0.5 rounded border px-1.5 py-0 text-[9px] font-semibold uppercase tracking-wide ${priorityBadgeClass(priority)}`}
                        >
                          {priority === "urgent" && <Flag className="h-2.5 w-2.5" aria-hidden />}
                          {priorityLabel(priority)}
                        </span>
                      )}
                      {!fullyReceived && due && (
                        <span className={`shrink-0 text-[10px] ${due.className}`}>{due.text}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-sm font-medium ${fullyReceived ? "text-emerald-500" : ""}`}>
                        {r.amount.toLocaleString()}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={(e) => { e.stopPropagation(); removeReceivable(r.id); }}
                      >
                        <Trash className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>

                  {isOpen && (
                  <>
                  <div className="pl-6 text-[11px] text-muted-foreground">
                    {decisionLabel(r)}
                  </div>

                  <div
                    className="grid grid-cols-1 gap-2 pl-6 sm:grid-cols-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="space-y-1">
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Priority</p>
                      <select
                        className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                        value={priority}
                        onChange={(e) =>
                          patchReceivable(r.id, { priority: e.target.value as ReceivablePriority })
                        }
                      >
                        <option value="urgent">Urgent</option>
                        <option value="high">High</option>
                        <option value="normal">Normal</option>
                        <option value="low">Low</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        {theyOweMe(r) ? "Collect by" : "Pay by"}
                      </p>
                      <Input
                        type="date"
                        className="h-8 text-xs"
                        value={r.dueDate ?? ""}
                        onChange={(e) =>
                          patchReceivable(r.id, { dueDate: e.target.value || undefined })
                        }
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1 text-center pl-6">
                    <div>
                      <div className="text-[10px] text-muted-foreground uppercase tracking-wide">Owed</div>
                      <div className="text-xs font-medium">{r.amount.toLocaleString()}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-emerald-300 uppercase tracking-wide">{theyOweMe(r) ? "Received" : "Paid"}</div>
                      <div className="text-xs font-medium text-emerald-200">{paid.toLocaleString()}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-amber-300 uppercase tracking-wide">Left</div>
                      <div className="text-xs font-medium text-amber-200">{pending.toLocaleString()}</div>
                    </div>
                  </div>

                  <div className="pl-6 space-y-2">
                    {isOpen && (r.payments ?? []).length > 0 && (
                      <div className="space-y-1">
                        {(r.payments ?? []).map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between text-xs bg-background/60 rounded px-2 py-1"
                          >
                            <span className="text-muted-foreground">
                              {p.date
                                ? new Date(p.date).toLocaleDateString("en-GB", {
                                    day: "2-digit",
                                    month: "short",
                                  })
                                : "Payment"}
                            </span>
                            <div className="flex items-center gap-1">
                              <span className="font-medium text-emerald-300">
                                {p.amount.toLocaleString()}
                              </span>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-5 w-5"
                                onClick={() => removeReceivablePayment(r.id, p.id)}
                              >
                                <Trash className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {pending > 0 && (
                      payingReceivableId === r.id ? (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <Input
                            type="number"
                            className="h-8 text-sm"
                            value={newPaymentAmount}
                            onChange={(e) => setNewPaymentAmount(e.target.value)}
                            placeholder={`Amount (max ${pending.toLocaleString()})`}
                            autoFocus
                            onKeyDown={(e) => submitOnEnter(e, () => addReceivablePayment(r.id))}
                          />
                          <div className="flex gap-2">
                            <Button size="sm" className="h-8" onClick={() => addReceivablePayment(r.id)}>
                              Save
                            </Button>
                            <Button
                              size="sm"
                              className="h-8"
                              variant="ghost"
                              onClick={() => { setPayingReceivableId(null); setNewPaymentAmount(""); }}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => {
                              setOpenReceivableId(r.id);
                              setPayingReceivableId(r.id);
                              setNewPaymentAmount("");
                            }}
                          >
                            <Plus className="h-3 w-3 mr-1" />
                            Record payment
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs text-emerald-400"
                            onClick={() => receiveRemaining(r.id)}
                          >
                            {theyOweMe(r) ? "Receive remaining" : "Pay remaining"}
                          </Button>
                        </div>
                      )
                    )}
                  </div>
                  </>
                  )}
                </div>
                );
              })}
            </div>
          )}

            </div>
            <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-border/50 bg-background pt-3">
              <div className="flex flex-col items-center gap-0.5 text-center">
                <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-emerald-300">
                  <ArrowDownToLine className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  To receive
                </div>
                <div className="text-sm font-medium text-emerald-200">{pendingToReceive.toLocaleString()}</div>
              </div>
              <div className="flex flex-col items-center gap-0.5 text-center">
                <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-amber-300">
                  <ArrowUpFromLine className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  To pay
                </div>
                <div className="text-sm font-medium text-amber-200">{pendingToPay.toLocaleString()}</div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>

    <Button
      onClick={() => setShowFinancial(true)}
      className="fixed bottom-24 right-6 h-14 w-14 rounded-full shadow-lg border border-border bg-background text-foreground hover:bg-muted p-0 z-50"
      aria-label="Financial decision"
      title="Financial decision"
    >
      <Wallet className="h-6 w-6 text-white" />
    </Button>

    {moneySource === "bank" && (
      <Button
        onClick={() => setShowMonthEnd(true)}
        className="fixed right-3 top-20 z-50 h-10 max-w-[calc(100vw-1.5rem)] gap-1.5 rounded-full border border-border bg-background px-3 text-foreground shadow-lg hover:bg-muted sm:right-6 sm:px-4"
        title="Month End"
        aria-label="Month End"
      >
        <CalendarDays className="h-4 w-4" />
        Month End
      </Button>
    )}

    <Button
      onClick={() => {
        setAdding((open) => {
          if (!open) scrollToAddFormPending.current = true;
          return !open;
        });
      }}
      className="fixed bottom-6 right-6 h-14 w-14 rounded-full shadow-lg bg-emerald-600 hover:bg-emerald-700 text-white border-0 p-0 z-50"
      aria-label="Add Expense"
    >
      <Plus className="h-6 w-6" />
    </Button>

    <Dialog open={showMonthEnd} onOpenChange={setShowMonthEnd}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Month End</DialogTitle>
          <DialogDescription>
            Close {formatMonthKey(monthKey)} and start {formatMonthKey(nextMonthKey(monthKey))}.
            Current month is saved to history first.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 py-2">
          <Button
            variant="outline"
            className="h-auto justify-start gap-3 p-4 text-left whitespace-normal"
            onClick={() => startNewMonth("keep")}
          >
            <Copy className="h-5 w-5 shrink-0 text-primary" />
            <span className="space-y-1">
              <span className="block font-medium">Keep same expenses</span>
              <span className="block text-xs text-muted-foreground font-normal">
                Carry this month&apos;s expense list into next month. Payment ticks reset to unpaid.
              </span>
            </span>
          </Button>
          <Button
            variant="outline"
            className="h-auto justify-start gap-3 p-4 text-left whitespace-normal"
            onClick={() => startNewMonth("fresh")}
          >
            <Sparkles className="h-5 w-5 shrink-0 text-amber-500" />
            <span className="space-y-1">
              <span className="block font-medium">Define new expenses</span>
              <span className="block text-xs text-muted-foreground font-normal">
                Clear expenses and start fresh for the new month. Amount stays — you can edit it.
              </span>
            </span>
          </Button>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setShowMonthEnd(false)}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>
  );
};

interface SubExpenseRowProps {
  node: SubExpense;
  depth: number;
  monthKey: string;
  ancestorHidden?: boolean;
  addingSubFor: string | null;
  setAddingSubFor: (id: string | null) => void;
  newSubName: string;
  setNewSubName: (v: string) => void;
  newSubAmount: string;
  setNewSubAmount: (v: string) => void;
  newSubSpentOn: string;
  setNewSubSpentOn: (v: string) => void;
  onAddSub: (parentId: string) => void;
  onRemove: (id: string) => void;
  onUpdateAmount: (id: string, amount: number) => void;
  onTogglePaid: (id: string) => void;
  onToggleHidden: (id: string) => void;
  onToggleDailySplit: (id: string) => void;
  onPatchSpentOn: (id: string, ymd: string) => void;
  inDailySplitTree?: boolean;
  subNameInputRef: RefObject<HTMLInputElement | null>;
}

const SubExpenseRow = ({
  node,
  depth,
  monthKey,
  ancestorHidden = false,
  inDailySplitTree = false,
  addingSubFor,
  setAddingSubFor,
  newSubName,
  setNewSubName,
  newSubAmount,
  setNewSubAmount,
  newSubSpentOn,
  setNewSubSpentOn,
  onAddSub,
  onRemove,
  onUpdateAmount,
  onTogglePaid,
  onToggleHidden,
  onToggleDailySplit,
  onPatchSpentOn,
  subNameInputRef,
}: SubExpenseRowProps) => {
  const effectiveHidden = Boolean(ancestorHidden || node.hidden);
  const groupDisplayAmount = effectiveHidden ? fullSubTreeAmount(node) : node.amount;
  const hasChildren = node.subExpenses.length > 0;
  const isPlus = !hasChildren && node.amount > 0;
  const stillToPay = unpaidForSub(node, ancestorHidden);

  // Sub can have nested children only if its own amount is 0 (acts as a group)
  const canHaveChildren = node.amount === 0 || hasChildren;
  const isGroupHeader = canHaveChildren && !isPlus;
  const { branches, leaves } = partitionSubChildren(node.subExpenses);
  const dayGroups = node.dailySplit ? groupLeavesBySpentOn(leaves, monthKey) : [];
  const monthDayMin = ymdInMonthKey(monthKey, 1);
  const monthDayMax = ymdInMonthKey(monthKey, daysInMonthKey(monthKey));
  const todayYmd = todayYmdForMonth(monthKey);
  const yesterdayYmd = yesterdayYmdForMonth(monthKey);

  const childInDailySplit = Boolean(inDailySplitTree || node.dailySplit);
  const leafSpentYmd =
    node.spentOn && isYmdInMonthKey(node.spentOn, monthKey) ? node.spentOn : todayYmd;
  const dayOptions = Array.from({ length: daysInMonthKey(monthKey) }, (_, i) => i + 1);

  const sharedChildProps = {
    monthKey,
    ancestorHidden: effectiveHidden,
    inDailySplitTree: childInDailySplit,
    addingSubFor,
    setAddingSubFor,
    newSubName,
    setNewSubName,
    newSubAmount,
    setNewSubAmount,
    newSubSpentOn,
    setNewSubSpentOn,
    onAddSub,
    onRemove,
    onUpdateAmount,
    onTogglePaid,
    onToggleHidden,
    onToggleDailySplit,
    onPatchSpentOn,
    subNameInputRef,
  };

  const renderAddForm = (compact: boolean) => (
    <div className="space-y-2">
      {node.dailySplit && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={newSubSpentOn === todayYmd ? "default" : "outline"}
            className="h-7 text-xs"
            onClick={() => setNewSubSpentOn(todayYmd)}
          >
            Today
          </Button>
          <Button
            type="button"
            size="sm"
            variant={newSubSpentOn === yesterdayYmd ? "default" : "outline"}
            className="h-7 text-xs"
            onClick={() => setNewSubSpentOn(yesterdayYmd)}
          >
            Yesterday
          </Button>
          <Input
            type="date"
            className="h-7 w-[9.5rem] text-xs"
            min={monthDayMin}
            max={monthDayMax}
            value={newSubSpentOn}
            onChange={(ev) => setNewSubSpentOn(ev.target.value)}
          />
        </div>
      )}
      <div className={`flex flex-col sm:flex-row gap-2 ${compact ? "" : ""}`}>
        <Input
          ref={subNameInputRef}
          className={`${compact ? "h-8" : "h-9"} text-sm flex-1 min-w-0`}
          value={newSubName}
          onChange={(ev) => setNewSubName(ev.target.value)}
          onKeyDown={(ev) => submitOnEnter(ev, () => onAddSub(node.id))}
          placeholder="Item name"
        />
        <div className="flex flex-wrap gap-2">
          <Input
            className={`${compact ? "h-8 sm:w-24" : "h-9 sm:w-28"} min-w-0 flex-1 text-sm`}
            type="number"
            value={newSubAmount}
            onChange={(ev) => setNewSubAmount(ev.target.value)}
            onKeyDown={(ev) => submitOnEnter(ev, () => onAddSub(node.id))}
            placeholder="Amount (- ok)"
          />
          <Button type="button" size="sm" className={compact ? "h-8" : "h-9"} onClick={() => onAddSub(node.id)}>
            Add
          </Button>
          <Button
            size="sm"
            className={compact ? "h-8" : "h-9"}
            variant="ghost"
            onClick={() => setAddingSubFor(null)}
          >
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-2">
      <div
        className={`flex flex-col gap-2 rounded p-2 text-sm transition-colors sm:flex-row sm:items-start sm:justify-between ${
          effectiveHidden ? "opacity-40 grayscale border-dashed border border-border/30" : ""
        } ${
          isPlus && !effectiveHidden ? "cursor-pointer hover:bg-muted/50 bg-muted/30" : "bg-muted/30"
        } ${node.paid && isPlus && !effectiveHidden ? "bg-emerald-500/10 ring-1 ring-emerald-500/30" : ""}`}
        onClick={(ev) => {
          if (!isPlus || effectiveHidden) return;
          const target = ev.target as HTMLElement;
          if (target.closest("input,button,a")) return;
          onTogglePaid(node.id);
        }}
      >
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-5 w-5 shrink-0 text-muted-foreground"
            title={effectiveHidden ? "Include in calculations" : "Hide from calculations"}
            onClick={(ev) => { ev.stopPropagation(); onToggleHidden(node.id); }}
          >
            {effectiveHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
          </Button>
          {isPlus && (
            <span
              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                node.paid
                  ? "border-emerald-500 bg-emerald-500 text-white"
                  : "border-amber-500/50 text-amber-600"
              }`}
              title={node.paid ? "Paid — click to undo" : "Unpaid — click to mark paid"}
            >
              {node.paid ? <Check className="h-2.5 w-2.5" /> : <span className="text-[9px] font-bold">!</span>}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <span
              className={`text-sm break-words block ${
                effectiveHidden ? "text-muted-foreground" : ""
              } ${node.paid && isPlus && !effectiveHidden ? "line-through text-muted-foreground" : ""}`}
            >
              {node.name}
            </span>
            {hasChildren && stillToPay > 0 && (
              <span className="text-[11px] font-medium text-amber-600 dark:text-amber-300 block">
                Still to pay {stillToPay.toLocaleString()}
              </span>
            )}
            {hasChildren && stillToPay === 0 && !effectiveHidden && (
              <span className="text-[11px] font-medium text-emerald-500">Paid</span>
            )}
            {isPlus && childInDailySplit && !effectiveHidden && (
              <div
                className="flex flex-wrap items-center gap-1.5 mt-1"
                onClick={(ev) => ev.stopPropagation()}
              >
                <span className="text-[10px] text-muted-foreground">Day</span>
                <select
                  className="h-6 min-w-[3rem] rounded-md border border-input bg-background px-1 text-[10px]"
                  value={Number(leafSpentYmd.slice(8, 10))}
                  onChange={(ev) =>
                    onPatchSpentOn(node.id, ymdInMonthKey(monthKey, Number(ev.target.value)))
                  }
                  aria-label={`Day of month for ${node.name}`}
                >
                  {dayOptions.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 self-end sm:self-auto">
          {hasChildren ? (
            <span className="w-20 text-right text-sm font-medium tabular-nums">
              {groupDisplayAmount.toLocaleString()}
            </span>
          ) : (
            <Input
              type="number"
              value={node.amount === 0 ? "" : node.amount}
              onChange={(ev) => onUpdateAmount(node.id, parseFloat(ev.target.value) || 0)}
              onClick={(ev) => ev.stopPropagation()}
              disabled={effectiveHidden}
              className="h-7 w-full max-w-[5rem] text-right text-sm"
            />
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={(ev) => { ev.stopPropagation(); onRemove(node.id); }}
          >
            <Trash className="h-3 w-3" />
          </Button>
        </div>
      </div>

      {isGroupHeader && !effectiveHidden && (
        <div
          className="flex items-start justify-between gap-2 py-0.5 pl-2 pr-1 sm:pl-6"
          onClick={(ev) => ev.stopPropagation()}
        >
          <div className="flex min-w-0 items-start gap-2">
            <Switch
              id={`daily-split-${node.id}`}
              checked={Boolean(node.dailySplit)}
              onCheckedChange={() => onToggleDailySplit(node.id)}
              className="shrink-0"
            />
            <label
              htmlFor={`daily-split-${node.id}`}
              className="cursor-pointer select-none text-[11px] leading-snug text-muted-foreground"
            >
              Split by day ({daysInMonthKey(monthKey)} days · {formatMonthKey(monthKey)})
            </label>
          </div>
        </div>
      )}

      {hasChildren && (
        <div className="ml-1 space-y-2 border-l border-border/50 pl-2 sm:ml-2 sm:pl-4">
          {node.dailySplit ? (
            <>
              {branches.map((child) => (
                <SubExpenseRow key={child.id} node={child} depth={depth + 1} {...sharedChildProps} />
              ))}
              {dayGroups.map(([ymd, items], idx) => {
                const strip = EXPENSE_DOT_COLORS[idx % EXPENSE_DOT_COLORS.length];
                const dayNum = Number(ymd.slice(8, 10));
                return (
                  <div
                    key={ymd}
                    className={`rounded-md border p-2 space-y-1.5 ${expenseCardTint(strip)}`}
                  >
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <span className="text-[11px] font-semibold text-foreground/90">
                        {formatSpentOnLabel(ymd, monthKey)}
                      </span>
                      <span className="text-[10px] text-muted-foreground">Day {dayNum}</span>
                    </div>
                    {items.map((leaf) => (
                      <SubExpenseRow
                        key={leaf.id}
                        node={leaf}
                        depth={depth + 1}
                        {...sharedChildProps}
                      />
                    ))}
                  </div>
                );
              })}
            </>
          ) : (
            node.subExpenses.map((child) => (
              <SubExpenseRow key={child.id} node={child} depth={depth + 1} {...sharedChildProps} />
            ))
          )}
        </div>
      )}

      {canHaveChildren && !effectiveHidden && (
        <div className="pl-1 sm:pl-4">
          {addingSubFor === node.id ? (
            renderAddForm(true)
          ) : (
            <Button
              variant="ghost"
              size="sm"
              type="button"
              className="h-7 max-w-full gap-1 px-1.5 text-xs font-normal text-muted-foreground hover:text-foreground"
              onClick={() => {
                setAddingSubFor(node.id);
                setNewSubName("");
                setNewSubAmount("");
                setNewSubSpentOn(todayYmdForMonth(monthKey));
              }}
            >
              <Plus className="h-3 w-3 shrink-0 opacity-60" />
              Add nested item
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

export default Index;
