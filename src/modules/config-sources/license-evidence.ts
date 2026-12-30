export function isVerifiableLicenseEvidence(evidence: string | null): boolean {
  if (typeof evidence !== "string" || evidence.trim().length < 10 || evidence.trim().length > 2000) return false;
  try {
    const url = new URL(evidence.trim());
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password) return false;
    if (!host.includes(".") || host === "localhost" || /(^|\\.)(example|invalid|test)$/.test(host)) return false;
    if (url.pathname === "/" && !url.search) return false;
    return true;
  } catch {
    return false;
  }
}
