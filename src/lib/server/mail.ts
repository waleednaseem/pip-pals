/**
 * Minimal mail sender.
 * - With RESEND_API_KEY (+ optional MAIL_FROM) it sends through Resend's HTTP API.
 * - Without a provider it prints the message to the server log so links still work in development.
 */
export type MailInput = { to: string; subject: string; text: string };

export async function sendMail({ to, subject, text }: MailInput): Promise<{ delivered: boolean }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`\n[mail:dev] To: ${to}\n[mail:dev] Subject: ${subject}\n[mail:dev] ${text}\n`);
    return { delivered: false };
  }
  const from = process.env.MAIL_FROM || "Pip Pals <onboarding@resend.dev>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, text }),
  });
  if (!response.ok) {
    console.error("[mail] send failed", response.status, await response.text().catch(() => ""));
    return { delivered: false };
  }
  return { delivered: true };
}

export function appOrigin(req: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL;
  if (configured) return configured.replace(/\/$/, "");
  const proto = (req.headers.get("x-forwarded-proto") || "").split(",")[0].trim();
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:8080";
  const scheme = proto || (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${scheme}://${host}`;
}
