import { hashPassword, json } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongo";
import { issueVerification } from "@/lib/server/verify";
import { isDisposableEmail, isValidEmailShape } from "@/lib/emailRules";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = String(body.email || "").trim().toLowerCase();
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!isValidEmailShape(email)) {
      return json({ ok: false, error: "Enter a valid email." }, 400);
    }
    if (isDisposableEmail(email)) {
      return json({ ok: false, error: "Use your real email. Temporary or fake email services are not allowed." }, 400);
    }
    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      return json(
        { ok: false, error: "Username must be 3-24 letters, numbers, or underscores." },
        400
      );
    }
    if (password.length < 8) {
      return json({ ok: false, error: "Password must be at least 8 characters." }, 400);
    }

    const db = await getDb();
    try {
      const result = await db.collection("users").insertOne({
        email,
        username,
        passwordHash: hashPassword(password),
        emailVerified: false,
        createdAt: new Date(),
      });
      await issueVerification(db, req, { _id: result.insertedId, email, username });
      return json({ ok: true, needsVerification: true, email });
    } catch (error) {
      if (typeof error === "object" && error && "code" in error && (error as { code?: number }).code === 11000) {
        return json({ ok: false, error: "That email or username is already used." }, 409);
      }
      throw error;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed";
    return json({ ok: false, error: message }, 500);
  }
}
