import type { KanbanBoard, KanbanData, KanbanTask, TeamRole } from "@/types/kanban";

export const TEAM_ROLES: { id: TeamRole; label: string; hint: string }[] = [
  { id: "boss", label: "Boss", hint: "Manages people, projects and products" },
  { id: "developer", label: "Developer", hint: "Builds tasks and moves them forward" },
  { id: "tester", label: "Tester", hint: "Checks work and reports bugs" },
  { id: "devops", label: "DevOps", hint: "Deploys and keeps things running" },
];

export const roleLabel = (role: string): string =>
  TEAM_ROLES.find((r) => r.id === role)?.label || role;

export const isTeamRole = (value: unknown): value is TeamRole =>
  typeof value === "string" && TEAM_ROLES.some((r) => r.id === value);

/** Only the boss can add or remove people, boards, columns and delete tasks. */
export const canManageTeam = (role: TeamRole | null | undefined): boolean => role === "boss";

export type SharedKanban = Pick<KanbanData, "boards" | "tasks"> & { deletedTaskIds: string[] };

export const emptyShared = (): SharedKanban => ({ boards: [], tasks: [], deletedTaskIds: [] });

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

const time = (iso: unknown): number => {
  const t = typeof iso === "string" ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? t : 0;
};

/** Keeps only well-formed tasks that sit on a board that exists, moving strays to that board's first column. */
const cleanTasks = (tasks: unknown, boards: KanbanBoard[]): KanbanTask[] => {
  if (!Array.isArray(tasks)) return [];
  const boardMap = new Map(boards.map((b) => [b.id, b]));
  const out: KanbanTask[] = [];
  for (const raw of tasks) {
    if (!isObj(raw) || typeof raw.id !== "string" || typeof raw.boardId !== "string") continue;
    const board = boardMap.get(raw.boardId);
    if (!board) continue;
    const columnOk = board.columns.some((c) => c.id === raw.columnId);
    const columnId = columnOk ? (raw.columnId as string) : board.columns[0]?.id;
    if (!columnId) continue;
    out.push({ ...(raw as unknown as KanbanTask), columnId });
  }
  return out;
};

/**
 * Merges what a teammate sent into what the server has.
 * - Boards/columns: only the boss can change them.
 * - Tasks: everyone can create and edit; the newest edit of each task wins.
 * - Deleting: only the boss; deleted ids are remembered so they cannot come back.
 */
export function mergeTeamKanban(server: SharedKanban, incoming: Partial<SharedKanban>, role: TeamRole): SharedKanban {
  const boss = role === "boss";
  const boards: KanbanBoard[] =
    boss && Array.isArray(incoming.boards) ? (incoming.boards as KanbanBoard[]) : server.boards;

  const tombstones = new Set(server.deletedTaskIds);
  if (boss && Array.isArray(incoming.deletedTaskIds)) {
    for (const id of incoming.deletedTaskIds) if (typeof id === "string") tombstones.add(id);
  }

  const byId = new Map<string, KanbanTask>();
  for (const t of cleanTasks(server.tasks, boards)) byId.set(t.id, t);
  for (const t of cleanTasks(incoming.tasks, boards)) {
    if (tombstones.has(t.id)) continue;
    const existing = byId.get(t.id);
    if (!existing || time(t.updatedAt) > time(existing.updatedAt)) byId.set(t.id, t);
  }
  for (const id of tombstones) byId.delete(id);

  return {
    boards,
    tasks: [...byId.values()],
    deletedTaskIds: [...tombstones].slice(-2000),
  };
}

/** Which people a board is for. Empty list means everyone on the team. */
export const boardHasMember = (board: Pick<KanbanBoard, "memberIds">, memberId: string): boolean =>
  !board.memberIds || board.memberIds.length === 0 || board.memberIds.includes(memberId);
