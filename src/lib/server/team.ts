import { ObjectId, type Db } from "mongodb";
import { currentUser, json } from "@/lib/server/auth";
import { MEMBER_COLOR_PALETTE } from "@/utils/kanban";
import type { TeamRole } from "@/types/kanban";

export type TeamMemberDoc = {
  userId: ObjectId;
  email: string;
  username: string;
  role: TeamRole;
  joinedAt: Date;
};

export type TeamInviteDoc = {
  email: string;
  role: TeamRole;
  invitedAt: Date;
  invitedBy: ObjectId;
};

export type TeamDoc = {
  _id: ObjectId;
  name: string;
  ownerId: ObjectId;
  members: TeamMemberDoc[];
  invites: TeamInviteDoc[];
  kanban: { boards: unknown[]; tasks: unknown[]; deletedTaskIds: string[] };
  rev: number;
  createdAt: Date;
  updatedAt: Date;
};

export const MAX_TEAM_MEMBERS = 100;

export async function requireVerifiedUser(db: Db, req: Request) {
  const user = await currentUser(db, req);
  if (!user) return { error: json({ ok: false, error: "Sign in first." }, 401) } as const;
  if (user.emailVerified === false) {
    return { error: json({ ok: false, error: "Confirm your email first." }, 403) } as const;
  }
  return { user } as const;
}

export function colorFor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  return MEMBER_COLOR_PALETTE[hash % MEMBER_COLOR_PALETTE.length];
}

export function memberView(m: TeamMemberDoc) {
  const id = String(m.userId);
  return {
    id,
    name: m.username,
    email: m.email,
    role: m.role,
    color: colorFor(id),
    linkedUserId: id,
    createdAt: m.joinedAt.toISOString(),
  };
}

export function parseId(value: string): ObjectId | null {
  return ObjectId.isValid(value) && String(new ObjectId(value)) === value ? new ObjectId(value) : null;
}

/** Joins every pending invite that matches this (verified) email. */
export async function acceptInvites(db: Db, user: { _id: ObjectId; email: string; username: string }) {
  const teams = db.collection<TeamDoc>("teams");
  const pending = await teams.find({ "invites.email": user.email }).toArray();
  for (const team of pending) {
    const invite = team.invites.find((i) => i.email === user.email);
    if (!invite) continue;
    const alreadyIn = team.members.some((m) => String(m.userId) === String(user._id));
    await teams.updateOne(
      { _id: team._id },
      {
        $pull: { invites: { email: user.email } },
        ...(alreadyIn
          ? {}
          : {
              $push: {
                members: {
                  userId: user._id,
                  email: user.email,
                  username: user.username,
                  role: invite.role,
                  joinedAt: new Date(),
                },
              },
            }),
        $set: { updatedAt: new Date() },
      }
    );
  }
}

export async function loadTeam(db: Db, idParam: string, userId: ObjectId) {
  const id = parseId(idParam);
  if (!id) return { error: json({ ok: false, error: "Team not found." }, 404) } as const;
  const team = await db.collection<TeamDoc>("teams").findOne({ _id: id });
  const me = team?.members.find((m) => String(m.userId) === String(userId));
  if (!team || !me) return { error: json({ ok: false, error: "Team not found." }, 404) } as const;
  return { team, me } as const;
}
