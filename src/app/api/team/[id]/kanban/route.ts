import { json } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongo";
import { loadTeam, requireVerifiedUser, type TeamDoc } from "@/lib/server/team";
import { mergeTeamKanban, type SharedKanban } from "@/utils/kanbanTeam";
import { normalizeKanbanData } from "@/utils/kanban";
import type { KanbanBoard, KanbanData } from "@/types/kanban";

export const runtime = "nodejs";

const MAX_BODY_CHARS = 6_000_000;

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const db = await getDb();
    const auth = await requireVerifiedUser(db, req);
    if ("error" in auth) return auth.error;

    const text = await req.text();
    if (text.length > MAX_BODY_CHARS) return json({ ok: false, error: "Too much data." }, 413);
    let body: { boards?: unknown; tasks?: unknown; deletedTaskIds?: unknown } = {};
    try {
      body = JSON.parse(text);
    } catch {
      return json({ ok: false, error: "Bad data." }, 400);
    }

    const teams = db.collection<TeamDoc>("teams");
    // Many people can save at once. Whoever loses the race re-reads, re-merges and tries again.
    for (let attempt = 0; attempt < 25; attempt++) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, 15 + Math.random() * 60 * Math.min(attempt, 6)));
      const found = await loadTeam(db, id, auth.user._id);
      if ("error" in found) return found.error;
      const { team, me } = found;

      // Boards are cleaned before they are saved; tasks are filtered inside the merge.
      const cleanBoards = Array.isArray(body.boards)
        ? (normalizeKanbanData({ boards: body.boards as KanbanBoard[] } as Partial<KanbanData>).boards)
        : undefined;

      const merged = mergeTeamKanban(
        team.kanban as unknown as SharedKanban,
        {
          boards: cleanBoards,
          tasks: Array.isArray(body.tasks) ? (body.tasks as KanbanData["tasks"]) : undefined,
          deletedTaskIds: Array.isArray(body.deletedTaskIds) ? (body.deletedTaskIds as string[]) : undefined,
        },
        me.role
      );

      const result = await teams.updateOne(
        { _id: team._id, rev: team.rev },
        { $set: { kanban: merged, updatedAt: new Date() }, $inc: { rev: 1 } }
      );
      if (result.matchedCount === 1) {
        return json({ ok: true, kanban: { ...merged, rev: team.rev + 1 } });
      }
    }
    return json({ ok: false, error: "Busy, try again." }, 409);
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : "Failed" }, 500);
  }
}
