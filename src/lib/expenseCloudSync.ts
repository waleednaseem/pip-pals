import { applyRemoteLocalStorage } from "@/lib/appHistory";
import { authHeaders } from "@/lib/session";

export const EXPENSE_STORAGE_KEY = "expense-calculator-data";
export const EXPENSE_HISTORY_KEY = "expense-calculator-history";

const EXPENSE_KEYS = new Set([EXPENSE_STORAGE_KEY, EXPENSE_HISTORY_KEY]);

type RemoteItem = { key: string; value: string; updatedAt?: string };

const remoteRevMs: Record<string, number> = {};

export function rememberExpenseLocalRevision() {
  const now = Date.now();
  for (const key of EXPENSE_KEYS) {
    if (localStorage.getItem(key) != null) remoteRevMs[key] = now;
  }
}

export async function pullExpenseCloudState(
  lastLocalEditAt: number,
): Promise<{ dataRaw: string | null; historyRaw: string | null } | null> {
  if (Date.now() - lastLocalEditAt < 2500) return null;

  const response = await fetch("/api/app/state", {
    credentials: "include",
    headers: authHeaders(),
  });
  if (response.status === 401) return null;
  if (!response.ok) return null;

  const data = await response.json().catch(() => ({}));
  if (!data?.ok || !Array.isArray(data.items)) return null;

  let changed = false;
  let dataRaw: string | null = null;
  let historyRaw: string | null = null;

  for (const item of data.items as RemoteItem[]) {
    if (!EXPENSE_KEYS.has(item.key)) continue;
    const serverTs = item.updatedAt ? new Date(item.updatedAt).getTime() : 0;
    if (serverTs > 0 && serverTs <= (remoteRevMs[item.key] || 0)) continue;

    const localVal = localStorage.getItem(item.key);
    if (localVal === item.value) {
      if (serverTs > 0) remoteRevMs[item.key] = serverTs;
      continue;
    }

    applyRemoteLocalStorage(item.key, item.value);
    if (serverTs > 0) remoteRevMs[item.key] = serverTs;
    changed = true;
    if (item.key === EXPENSE_STORAGE_KEY) dataRaw = item.value;
    if (item.key === EXPENSE_HISTORY_KEY) historyRaw = item.value;
  }

  if (!changed) return null;

  return {
    dataRaw: dataRaw ?? localStorage.getItem(EXPENSE_STORAGE_KEY),
    historyRaw: historyRaw ?? localStorage.getItem(EXPENSE_HISTORY_KEY),
  };
}