import { randomBytes } from "node:crypto";
import type { Db, ObjectId } from "mongodb";
import { appOrigin, sendMail } from "@/lib/server/mail";

const VERIFY_TTL_MS = 1000 * 60 * 60 * 48;

export async function issueVerification(db: Db, req: Request, user: { _id: ObjectId; email: string; username: string }) {
  const token = randomBytes(24).toString("hex");
  await db.collection("email_verifications").insertOne({
    token,
    userId: user._id,
    email: user.email,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + VERIFY_TTL_MS),
  });
  const link = `${appOrigin(req)}/verify-email?token=${token}`;
  await sendMail({
    to: user.email,
    subject: "Confirm your email for Pip Pals",
    text: `Hi ${user.username},\n\nConfirm this is your real email by opening:\n${link}\n\nThe link works for 48 hours.`,
  });
  return link;
}
