import { randomBytes } from "node:crypto";
import { json, publicUser, sessionCookieValue, wantsSecureCookie } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongo";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const token = String(body.token || "").trim();
    if (!token) return json({ ok: false, error: "Missing link token." }, 400);

    const db = await getDb();
    const record = await db.collection("email_verifications").findOne({ token });
    if (!record || record.expiresAt < new Date()) {
      return json({ ok: false, error: "This link is invalid or expired. Ask for a new one." }, 400);
    }
    const user = await db.collection("users").findOne({ _id: record.userId });
    if (!user) return json({ ok: false, error: "Account not found." }, 404);

    await db.collection("users").updateOne(
      { _id: user._id },
      { $set: { emailVerified: true, emailVerifiedAt: new Date() } }
    );
    await db.collection("email_verifications").deleteMany({ userId: user._id });

    const sid = randomBytes(32).toString("hex");
    await db.collection("sessions").insertOne({ token: sid, userId: user._id, createdAt: new Date() });
    return json(
      { ok: true, token: sid, user: publicUser(user as unknown as { email: string; username: string }) },
      200,
      { "Set-Cookie": sessionCookieValue(sid, wantsSecureCookie(req)) }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed";
    return json({ ok: false, error: message }, 500);
  }
}
