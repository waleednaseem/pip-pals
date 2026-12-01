import { json } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongo";
import { issueVerification } from "@/lib/server/verify";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = String(body.email || "").trim().toLowerCase();
    const db = await getDb();
    const user = await db.collection("users").findOne({ email });
    // Same answer whether or not the account exists, so emails can't be probed.
    if (user && user.emailVerified === false) {
      const recent = await db.collection("email_verifications").findOne({
        userId: user._id,
        createdAt: { $gt: new Date(Date.now() - 30_000) },
      });
      if (!recent) {
        await issueVerification(db, req, { _id: user._id, email: user.email, username: user.username });
      }
    }
    return json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed";
    return json({ ok: false, error: message }, 500);
  }
}
