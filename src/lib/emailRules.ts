const DISPOSABLE_DOMAINS = new Set([
  "yopmail.com", "yopmail.net", "yopmail.fr", "mailinator.com", "guerrillamail.com", "guerrillamail.net",
  "10minutemail.com", "10minutemail.net", "tempmail.com", "temp-mail.org", "temp-mail.io", "throwaway.email",
  "trashmail.com", "getnada.com", "sharklasers.com", "maildrop.cc", "dispostable.com", "fakeinbox.com",
  "mailnesia.com", "mintemail.com", "mohmal.com", "emailondeck.com", "spamgourmet.com", "tempail.com",
  "moakt.com", "burnermail.io", "discard.email", "tempinbox.com", "mytemp.email", "fakemail.net",
]);

export function emailDomain(email: string): string {
  return String(email || "").trim().toLowerCase().split("@")[1] || "";
}

export function isValidEmailShape(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || "").trim());
}

export function isDisposableEmail(email: string): boolean {
  const domain = emailDomain(email);
  if (!domain) return false;
  if (DISPOSABLE_DOMAINS.has(domain)) return true;
  return [...DISPOSABLE_DOMAINS].some((d) => domain.endsWith(`.${d}`));
}
