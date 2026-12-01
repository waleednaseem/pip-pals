import { json } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongo";
import { loadTeam, memberView, requireVerifiedUser } from "@/lib/server/team";

export const runtime = "nodejs";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const db = await getDb();
    const auth = await requireVerifiedUser(db, req);
    if ("error" in auth) return auth.error;
    const found = await loadTeam(db, id, auth.user._id);
    if ("error" in found) return found.error;
    const { team, me } = found;
    return json({
      ok: true,
      team: {
        id: String(team._id),
        name: team.name,
        myRole: me.role,
        myUserId: String(auth.user._id),
        members: team.members.map(memberView),
        invites: me.role === "boss" ? team.invites.map((i) => ({ email: i.email, role: i.role })) : [],
      },
      kanban: { ...team.kanban, rev: team.rev },
    });
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : "Failed" }, 500);
  }
}
