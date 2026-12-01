import { authHeaders } from "@/lib/session";
import type { KanbanMember, TeamRole } from "@/types/kanban";

export type TeamMemberView = KanbanMember & { role: TeamRole; email: string };

export type TeamSummary = { id: string; name: string; memberCount: number; myRole: TeamRole };

export type TeamDetail = {
  id: string;
  name: string;
  myRole: TeamRole;
  myUserId: string;
  members: TeamMemberView[];
  invites: { email: string; role: TeamRole }[];
};

export type RemoteKanban = { boards: unknown[]; tasks: unknown[]; deletedTaskIds: string[]; rev: number };

type Result<T> = { ok: boolean; data: T; error: string };

async function call<T>(url: string, init?: RequestInit): Promise<Result<T>> {
  const fail = (error: string): Result<T> => ({ ok: false, data: undefined as unknown as T, error });
  try {
    const response = await fetch(url, {
      credentials: "include",
      ...init,
      headers: authHeaders({ "Content-Type": "application/json", ...(init?.headers as Record<string, string>) }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data?.ok === false) {
      return fail(data?.error || "Something went wrong.");
    }
    return { ok: true, data: data as T, error: "" };
  } catch {
    return fail("Could not reach the server.");
  }
}

export const teamApi = {
  list: () => call<{ teams: TeamSummary[] }>("/api/team"),
  create: (name: string) => call<{ id: string }>("/api/team", { method: "POST", body: JSON.stringify({ name }) }),
  get: (id: string) => call<{ team: TeamDetail; kanban: RemoteKanban }>(`/api/team/${id}`),
  save: (id: string, body: { boards?: unknown; tasks: unknown; deletedTaskIds: string[] }) =>
    call<{ kanban: RemoteKanban }>(`/api/team/${id}/kanban`, { method: "PUT", body: JSON.stringify(body) }),
  invite: (id: string, email: string, role: TeamRole) =>
    call<{ status: "joined" | "invited" }>(`/api/team/${id}/members`, {
      method: "POST",
      body: JSON.stringify({ email, role }),
    }),
  setRole: (id: string, userId: string, role: TeamRole) =>
    call<object>(`/api/team/${id}/members`, { method: "PATCH", body: JSON.stringify({ userId, role }) }),
  remove: (id: string, target: { userId: string } | { inviteEmail: string }) =>
    call<object>(`/api/team/${id}/members`, { method: "DELETE", body: JSON.stringify(target) }),
};
