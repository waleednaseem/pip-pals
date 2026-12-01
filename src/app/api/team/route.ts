import { json } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongo";
import { acceptInvites, requireVerifiedUser, type TeamDoc } from "@/lib/server/team";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const db = await getDb();
    const auth = await requireVerifiedUser(db, req);
    if ("error" in auth) return auth.error;
    const { user } = auth;
    await acceptInvites(db, { _id: user._id, email: user.email, username: user.username });

    const teams = await db
      .collection<TeamDoc>("teams")
      .find({ "members.userId": user._id })
      .project({ name: 1, members: 1 })
      .toArray();
    return json({
      ok: true,
      teams: teams.map((t) => ({
        id: String(t._id),
        name: t.name,
        memberCount: t.members.length,
        myRole: t.members.find((m) => String(m.userId) === String(user._id))?.role,
      })),
    });
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : "Failed" }, 500);
  }
}

export async function POST(req: Request) {
  try {
    const db = await getDb();
    const auth = await requireVerifiedUser(db, req);
    if ("error" in auth) return auth.error;
    const { user } = auth;
    const body = await req.json().catch(() => ({}));
    const name = String(body.name || "").trim().slice(0, 60);
    if (!name) return json({ ok: false, error: "Give the team a name." }, 400);

    const now = new Date();
    const result = await db.collection("teams").insertOne({
      name,
      ownerId: user._id,
      members: [{ userId: user._id, email: user.email, username: user.username, role: "boss", joinedAt: now }],
      invites: [],
      kanban: { boards: [], tasks: [], deletedTaskIds: [] },
      rev: 1,
      createdAt: now,
      updatedAt: now,
    });
    return json({ ok: true, id: String(result.insertedId) });
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : "Failed" }, 500);
  }
}
