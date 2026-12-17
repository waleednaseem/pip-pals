import { applyRemoteLocalStorage } from "@/lib/appHistory";
import { authHeaders } from "@/lib/session";

export const EXPENSE_STORAGE_KEY = "expense-calculator-data";
export const EXPENSE_HISTORY_KEY = "expense-calculator-history";

const EXPENSE_KEYS = [EXPENSE_STORAGE_KEY, EXPENSE_HISTORY_KEY] as const;

type RemoteItem = { key: string; value: string; updatedAt?: string };

function isEmptyExpensePayload(key: string, raw: string): boolean {
  try {
    if (key === EXPENSE_STORAGE_KEY) {
      const d = JSON.parse(raw) as {
        salary?: number;
        expenses?: unknown[];
        receivables?: unknown[];
      };
      const salary = d.salary || 0;
      const expenses = Array.isArray(d.expenses) ? d.expenses.length : 0;
      const receivables = Array.isArray(d.receivables) ? d.receivables.length : 0;
      return salary === 0 && expenses === 0 && receivables === 0;
    }
    if (key === EXPENSE_HISTORY_KEY) {
      const list = JSON.parse(raw);
      return !Array.isArray(list) || list.length === 0;
    }
  } catch {
    return true;
  }
  return false;
}

function queueCloudSave(key: string, value: string) {
  applyRemoteLocalStorage(key, value);
  localStorage.setItem(key, value);
}

/** One-time safe merge when opening the calculator (never overwrite real data with empty). */
export async function mergeExpenseCloudOnce(): Promise<void> {
  const response = await fetch("/api/app/state", {
    credentials: "include",
    headers: authHeaders(),
  });
  if (response.status === 401 || !response.ok) return;

  const data = await response.json().catch(() => ({}));
  if (!data?.ok || !Array.isArray(data.items)) return;

  const remoteByKey = new Map<string, RemoteItem>();
  for (const item of data.items as RemoteItem[]) {
    if (EXPENSE_KEYS.includes(item.key as (typeof EXPENSE_KEYS)[number])) {
      remoteByKey.set(item.key, item);
    }
  }

  for (const key of EXPENSE_KEYS) {
    const localVal = localStorage.getItem(key);
    const remote = remoteByKey.get(key);
    const remoteVal = remote?.value;
    const remoteTs = remote?.updatedAt ? new Date(remote.updatedAt).getTime() : 0;

    const localEmpty = localVal == null || isEmptyExpensePayload(key, localVal);
    const remoteEmpty = remoteVal == null || isEmptyExpensePayload(key, remoteVal);

    if (localEmpty && remoteEmpty) continue;
    if (localEmpty && !remoteEmpty && remoteVal) {
      applyRemoteLocalStorage(key, remoteVal);
      continue;
    }
    if (!localEmpty && remoteEmpty && localVal) {
      queueCloudSave(key, localVal);
      continue;
    }
    if (!localEmpty && !remoteEmpty && remoteVal && localVal) {
      if (remoteTs > 0 && localVal !== remoteVal) {
        applyRemoteLocalStorage(key, remoteVal);
      } else if (localVal !== remoteVal) {
        queueCloudSave(key, localVal);
      }
    }
  }
}

/** Local write only (hydrate / first load). */
export function writeExpenseLocal(key: string, value: string) {
  applyRemoteLocalStorage(key, value);
}

/** Immediate cloud PUT (in addition to localStorage sync queue). */
export async function flushExpenseDataToCloudNow(json: string): Promise<void> {
  if (!json) return;
  try {
    await fetch("/api/app/state", {
      method: "PUT",
      credentials: "include",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ key: EXPENSE_STORAGE_KEY, value: json }),
    });
  } catch {
    /* queued via localStorage.setItem if called after */
  }
}