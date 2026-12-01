import { json } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongo";
import { appOrigin, sendMail } from "@/lib/server/mail";
import { isDisposableEmail, isValidEmailShape } from "@/lib/emailRules";
import { isTeamRole } from "@/utils/kanbanTeam";
import { loadTeam, MAX_TEAM_MEMBERS, requireVerifiedUser, type TeamDoc } from "@/lib/server/team";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

async function bossContext(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const db = await getDb();
  const auth = await requireVerifiedUser(db, req);
  if ("error" in auth) return { error: auth.error } as const;
  const found = await loadTeam(db, id, auth.user._id);
  if ("error" in found) return { error: found.error } as const;
  if (found.me.role !== "boss") {
    return { error: json({ ok: false, error: "Only the boss can do this." }, 403) } as const;
  }
  return { db, user: auth.user, team: found.team } as const;
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    const c = await bossContext(req, ctx);
    if ("error" in c) return c.error;
    const body = await req.json().catch(() => ({}));
    const email = String(body.email || "").trim().toLowerCase();
    const role = body.role;
    if (!isValidEmailShape(email)) return json({ ok: false, error: "Enter a valid email." }, 400);
    if (isDisposableEmail(email)) {
      return json({ ok: false, error: "Use a real work or personal email, not a temporary one." }, 400);
    }
    if (!isTeamRole(role)) return json({ ok: false, error: "Pick a role." }, 400);

    const { db, team, user } = c;
    if (team.members.length + team.invites.length >= MAX_TEAM_MEMBERS) {
      return json({ ok: false, error: "Team is full." }, 400);
    }
    if (team.members.some((m) => m.email === email)) {
      return json({ ok: false, error: "That person is already in the team." }, 409);
    }
    if (team.invites.some((i) => i.email === email)) {
      return json({ ok: false, error: "Already invited. They join when they confirm that email." }, 409);
    }

    const teams = db.collection<TeamDoc>("teams");
    const existing = await db.collection("users").findOne({ email, emailVerified: { $ne: false } });
    if (existing) {
      await teams.updateOne(
        { _id: team._id },
        {
          $push: {
            members: {
              userId: existing._id,
              email,
              username: existing.username,
              role,
              joinedAt: new Date(),
            },
          },
          $set: { updatedAt: new Date() },
        }
      );
      return json({ ok: true, status: "joined" });
    }

    await teams.updateOne(
      { _id: team._id },
      {
        $push: { invites: { email, role, invitedAt: new Date(), invitedBy: user._id } },
        $set: { updatedAt: new Date() },
      }
    );
    await sendMail({
      to: email,
      subject: `${user.username} invited you to ${team.name} on Pip Pals`,
      text: `You were invited to "${team.name}" as ${role}.\nCreate your account with this same email and confirm it:\n${appOrigin(req)}/signup`,
    });
    return json({ ok: true, status: "invited" });
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : "Failed" }, 500);
  }
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const c = await bossContext(req, ctx);
    if ("error" in c) return c.error;
    const body = await req.json().catch(() => ({}));
    const userId = String(body.userId || "");
    const role = body.role;
    if (!isTeamRole(role)) return json({ ok: false, error: "Pick a role." }, 400);
    const { db, team } = c;
    const target = team.members.find((m) => String(m.userId) === userId);
    if (!target) return json({ ok: false, error: "Person not found." }, 404);
    const bosses = team.members.filter((m) => m.role === "boss").length;
    if (target.role === "boss" && role !== "boss" && bosses <= 1) {
      return json({ ok: false, error: "A team needs at least one boss." }, 400);
    }
    await db.collection<TeamDoc>("teams").updateOne(
      { _id: team._id, "members.userId": target.userId },
      { $set: { "members.$.role": role, updatedAt: new Date() } }
    );
    return json({ ok: true });
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : "Failed" }, 500);
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const c = await bossContext(req, ctx);
    if ("error" in c) return c.error;
    const body = await req.json().catch(() => ({}));
    const { db, team } = c;
    const teams = db.collection<TeamDoc>("teams");

    if (typeof body.inviteEmail === "string") {
      await teams.updateOne(
        { _id: team._id },
        { $pull: { invites: { email: body.inviteEmail.toLowerCase() } }, $set: { updatedAt: new Date() } }
      );
      return json({ ok: true });
    }

    const userId = String(body.userId || "");
    const target = team.members.find((m) => String(m.userId) === userId);
    if (!target) return json({ ok: false, error: "Person not found." }, 404);
    const bosses = team.members.filter((m) => m.role === "boss").length;
    if (target.role === "boss" && bosses <= 1) {
      return json({ ok: false, error: "A team needs at least one boss." }, 400);
    }
    await teams.updateOne(
      { _id: team._id },
      { $pull: { members: { userId: target.userId } }, $set: { updatedAt: new Date() } }
    );
    return json({ ok: true });
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : "Failed" }, 500);
  }
}
