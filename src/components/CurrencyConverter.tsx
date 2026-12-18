import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowRightLeft, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { refreshDailyRates } from "@/utils/exchangeRates";

type Currency = "CAD" | "USD" | "AED" | "PKR" | "INR";

interface ExchangeRates {
  [key: string]: number;
}

const CURRENCIES = [
  { code: "CAD", name: "Canadian Dollar", flag: "🇨🇦" },
  { code: "USD", name: "US Dollar", flag: "🇺🇸" },
  { code: "AED", name: "UAE Dirham", flag: "🇦🇪" },
  { code: "PKR", name: "Pakistani Rupee", flag: "🇵🇰" },
  { code: "INR", name: "Indian Rupee", flag: "🇮🇳" },
];

const formatCurrency = (value: number, currency: string) => {
  if (!isFinite(value)) return "-";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
};

export default function CurrencyConverter() {
  const { toast } = useToast();
  const [amount, setAmount] = useState<string>("1");
  const [fromCurrency, setFromCurrency] = useState<Currency>("USD");
  const [toCurrency, setToCurrency] = useState<Currency>("CAD");
  const [exchangeRates, setExchangeRates] = useState<ExchangeRates>({});
  const [loading, setLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetchExchangeRates = async (force = false) => {
    setLoading(true);
    try {
      const pack = await refreshDailyRates(force);
      setExchangeRates(pack.rates);
      setLastUpdated(pack.date ? new Date(`${pack.date}T00:00:00`) : new Date());
      if (force) {
        toast({
          title: "Exchange rates updated",
          description: `Rates for ${pack.date || "today"} are ready`,
        });
      }
    } catch (error) {
      console.error("Failed to fetch exchange rates:", error);
      toast({
        title: "Error",
        description: "Failed to fetch exchange rates. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExchangeRates();
  }, []);

  const convertedAmount = useMemo(() => {
    const amountNum = parseFloat(amount) || 0;
    if (!exchangeRates[fromCurrency] || !exchangeRates[toCurrency]) return null;
    
    const inUSD = amountNum / exchangeRates[fromCurrency];
    return inUSD * exchangeRates[toCurrency];
  }, [amount, fromCurrency, toCurrency, exchangeRates]);

  const handleSwapCurrencies = () => {
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
  };

  const allConversions = useMemo(() => {
    const amountNum = parseFloat(amount) || 0;
    if (!exchangeRates[fromCurrency]) return [];
    
    const inUSD = amountNum / exchangeRates[fromCurrency];
    
    return CURRENCIES.filter(c => c.code !== fromCurrency).map(currency => ({
      ...currency,
      value: inUSD * (exchangeRates[currency.code] || 0),
    }));
  }, [amount, fromCurrency, exchangeRates]);

  return (
    <div className="min-w-0 max-w-full space-y-5">
      <Card className="card-accent-top w-full min-w-0">
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-[hsl(199_100%_50%/0.12)] border border-[hsl(199_100%_50%/0.2)]">
                <ArrowRightLeft className="h-4 w-4 text-[hsl(199_100%_55%)]" />
              </div>
              <CardTitle className="text-sm">Currency Converter</CardTitle>
            </div>
            <div className="flex items-center gap-2">
              {lastUpdated && <span className="text-[10px] text-[hsl(215_20%_40%)]">{lastUpdated.toLocaleTimeString()}</span>}
              <Button variant="outline" size="sm" onClick={() => fetchExchangeRates(true)} disabled={loading} className="h-8 text-xs gap-1.5">
                <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label className="label-premium">From</Label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                placeholder="Enter amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="font-mono text-lg"
              />
              <Select value={fromCurrency} onValueChange={(v) => setFromCurrency(v as Currency)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CURRENCIES.map((currency) => (
                    <SelectItem key={currency.code} value={currency.code}>
                      {currency.flag} {currency.code} - {currency.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex justify-center">
            <Button variant="outline" size="icon" onClick={handleSwapCurrencies} className="rounded-full w-8 h-8">
              <ArrowRightLeft className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="space-y-1.5">
            <Label className="label-premium">To</Label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl" style={{background: "hsl(199 100% 50% / 0.08)", border: "1px solid hsl(199 100% 50% / 0.2)"}}>
                <div className="text-xl font-bold font-mono-num text-[hsl(199_100%_55%)]">
                  {convertedAmount == null
                    ? loading ? <span className="text-sm text-[hsl(215_20%_45%)]">Loading...</span> : "—"
                    : formatCurrency(convertedAmount, toCurrency)}
                </div>
              </div>
              <Select value={toCurrency} onValueChange={(v) => setToCurrency(v as Currency)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CURRENCIES.map((currency) => (
                    <SelectItem key={currency.code} value={currency.code}>
                      {currency.flag} {currency.code} - {currency.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Exchange Rate Info */}
          {exchangeRates[fromCurrency] && exchangeRates[toCurrency] && (
            <div className="p-3 rounded-lg bg-muted/40 text-center">
              <p className="text-sm text-muted-foreground">
                1 {fromCurrency} = {(exchangeRates[toCurrency] / exchangeRates[fromCurrency]).toFixed(4)} {toCurrency}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* All Conversions */}
      <Card>
        <CardHeader>
          <CardTitle>All Conversions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {allConversions.map((currency) => (
              <div key={currency.code} className="p-4 rounded-lg bg-muted/40 border border-border">
                <div className="text-2xl mb-1">{currency.flag}</div>
                <div className="text-sm text-muted-foreground mb-1">{currency.name}</div>
                <div className="text-lg font-bold font-mono">
                  {formatCurrency(currency.value, currency.code)}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
