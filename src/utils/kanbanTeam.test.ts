import { describe, expect, it } from "vitest";
import type { KanbanBoard, KanbanTask } from "@/types/kanban";
import { createBoard, createEmptyTask } from "@/utils/kanban";
import { mergeTeamKanban, canManageTeam, emptyShared, boardHasMember, type SharedKanban } from "@/utils/kanbanTeam";
import { isDisposableEmail, isValidEmailShape } from "@/lib/emailRules";

const setup = () => {
  const board = createBoard("Alpha", "🚀", "#3b82f6", "simple", "project");
  const todo = board.columns[0].id;
  const server: SharedKanban = { boards: [board], tasks: [], deletedTaskIds: [] };
  return { board, todo, server };
};

const task = (board: KanbanBoard, title: string, updatedAt: string, columnId = board.columns[0].id): KanbanTask => ({
  ...createEmptyTask(board.id, columnId, title, 0),
  updatedAt,
});

describe("mergeTeamKanban", () => {
  it("lets any member create a task", () => {
    const { board, server } = setup();
    const t = task(board, "Build login", "2026-01-01T10:00:00Z");
    const merged = mergeTeamKanban(server, { tasks: [t] }, "developer");
    expect(merged.tasks.map((x) => x.title)).toEqual(["Build login"]);
  });

  it("keeps everyone's new tasks when two people save at once", () => {
    const { board, server } = setup();
    const a = task(board, "From dev", "2026-01-01T10:00:00Z");
    const b = task(board, "From tester", "2026-01-01T10:00:01Z");
    const afterDev = mergeTeamKanban(server, { tasks: [a] }, "developer");
    const afterTester = mergeTeamKanban(afterDev, { tasks: [b] }, "tester");
    expect(afterTester.tasks).toHaveLength(2);
  });

  it("newest edit of the same task wins, older edit is ignored", () => {
    const { board, server } = setup();
    const base = task(board, "Fix bug", "2026-01-01T10:00:00Z");
    const stored = mergeTeamKanban(server, { tasks: [base] }, "tester");
    const newer = { ...base, title: "Fix bug (done)", updatedAt: "2026-01-01T11:00:00Z" };
    const older = { ...base, title: "stale", updatedAt: "2026-01-01T09:00:00Z" };
    const first = mergeTeamKanban(stored, { tasks: [newer] }, "developer");
    const second = mergeTeamKanban(first, { tasks: [older] }, "devops");
    expect(second.tasks[0].title).toBe("Fix bug (done)");
  });

  it("ignores board changes from non-bosses", () => {
    const { board, server } = setup();
    const renamed = { ...board, name: "Hacked" };
    const merged = mergeTeamKanban(server, { boards: [renamed] }, "developer");
    expect(merged.boards[0].name).toBe("Alpha");
  });

  it("applies board changes from the boss", () => {
    const { board, server } = setup();
    const second = createBoard("Beta", "📦", "#22c55e", "simple", "product");
    const merged = mergeTeamKanban(server, { boards: [board, second] }, "boss");
    expect(merged.boards.map((b) => b.name)).toEqual(["Alpha", "Beta"]);
    expect(merged.boards[1].kind).toBe("product");
  });

  it("only the boss can delete, and deleted tasks stay deleted", () => {
    const { board, server } = setup();
    const t = task(board, "Old", "2026-01-01T10:00:00Z");
    const stored = mergeTeamKanban(server, { tasks: [t] }, "developer");

    const blocked = mergeTeamKanban(stored, { deletedTaskIds: [t.id] }, "developer");
    expect(blocked.tasks).toHaveLength(1);

    const removed = mergeTeamKanban(stored, { deletedTaskIds: [t.id] }, "boss");
    expect(removed.tasks).toHaveLength(0);

    const comeBack = mergeTeamKanban(removed, { tasks: [t] }, "tester");
    expect(comeBack.tasks).toHaveLength(0);
  });

  it("drops tasks that point to a board that does not exist", () => {
    const { server } = setup();
    const other = createBoard("Ghost", "👻", "#000", "simple");
    const stray = task(other, "Lost", "2026-01-01T10:00:00Z");
    const merged = mergeTeamKanban(server, { tasks: [stray] }, "developer");
    expect(merged.tasks).toHaveLength(0);
  });

  it("moves a task with a removed column into the first column", () => {
    const { board, server } = setup();
    const t = task(board, "Odd column", "2026-01-01T10:00:00Z", "does-not-exist");
    const merged = mergeTeamKanban(server, { tasks: [t] }, "developer");
    expect(merged.tasks[0].columnId).toBe(board.columns[0].id);
  });

  it("handles 17 people saving 6 projects + products without losing a task", () => {
    const boards = [
      ...Array.from({ length: 6 }, (_, i) => createBoard(`Project ${i + 1}`, "🚀", "#3b82f6", "software", "project")),
      createBoard("Product A", "📦", "#22c55e", "software", "product"),
      createBoard("Product B", "📦", "#a855f7", "software", "product"),
    ];
    let state: SharedKanban = mergeTeamKanban(emptyShared(), { boards }, "boss");
    const roles = [
      ...Array(11).fill("developer"),
      ...Array(4).fill("tester"),
      ...Array(2).fill("devops"),
    ] as const;
    let total = 0;
    roles.forEach((role, personIndex) => {
      boards.forEach((b, boardIndex) => {
        if ((personIndex + boardIndex) % 3 !== 0) return;
        const t = task(b, `P${personIndex}-B${boardIndex}`, new Date(2026, 0, 1, 10, personIndex, boardIndex).toISOString());
        state = mergeTeamKanban(state, { tasks: [t] }, role);
        total += 1;
      });
    });
    expect(state.tasks).toHaveLength(total);
    expect(state.boards).toHaveLength(8);
  });
});

describe("team rules", () => {
  it("only the boss manages the team", () => {
    expect(canManageTeam("boss")).toBe(true);
    for (const role of ["developer", "tester", "devops"] as const) expect(canManageTeam(role)).toBe(false);
  });

  it("empty member list means the board is for everyone", () => {
    expect(boardHasMember({ memberIds: [] }, "u1")).toBe(true);
    expect(boardHasMember({ memberIds: ["u2"] }, "u1")).toBe(false);
    expect(boardHasMember({ memberIds: ["u1"] }, "u1")).toBe(true);
  });
});

describe("email rules", () => {
  it("accepts normal emails and rejects bad shapes", () => {
    expect(isValidEmailShape("ali@company.com")).toBe(true);
    expect(isValidEmailShape("ali@company")).toBe(false);
    expect(isValidEmailShape("no spaces@x.com")).toBe(false);
  });

  it("blocks temporary / fake inbox services", () => {
    for (const e of ["a@yopmail.com", "a@mailinator.com", "a@sub.guerrillamail.com", "A@TEMP-MAIL.ORG"]) {
      expect(isDisposableEmail(e)).toBe(true);
    }
    expect(isDisposableEmail("a@gmail.com")).toBe(false);
    expect(isDisposableEmail("a@company.com")).toBe(false);
  });
});
