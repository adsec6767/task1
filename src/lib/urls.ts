import { createHash, randomBytes } from "crypto";

const PRIVATE_HOST_PATTERN =
  /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|169\.254\.|::1|\[::1\])/i;

export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export function hostnameOf(value: string): string | null {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function isPublicHttpUrl(value: string): boolean {
  if (!isHttpUrl(value)) return false;
  const host = hostnameOf(value);
  if (!host) return false;
  if (PRIVATE_HOST_PATTERN.test(host)) return false;
  return true;
}

/**
 * A short link destination is only allowed when its host matches the host of
 * one of the user's authorized offer URLs. This prevents TASKSIO from becoming
 * an open redirector.
 */
export function destinationAllowedForOffer(destination: string, offerUrls: string[]): boolean {
  if (!isHttpUrl(destination)) return false;
  const target = hostnameOf(destination);
  if (!target) return false;
  const allowed = new Set(
    offerUrls.map((u) => hostnameOf(u)).filter((h): h is string => Boolean(h))
  );
  if (!allowed.size) return false;
  if (allowed.has(target)) return true;
  // Allow subdomains of an authorized advertiser domain, but not arbitrary hosts.
  for (const host of allowed) {
    if (target.endsWith(`.${host}`)) return true;
  }
  return false;
}

export function appendTrackingParams(
  destination: string,
  params: Record<string, string | null | undefined>
): string {
  let url: URL;
  try {
    url = new URL(destination);
  } catch {
    return destination;
  }

  for (const [key, value] of Object.entries(params)) {
    if (!value) continue;
    const token = `{${key}}`;
    if (url.toString().includes(token)) {
      url = new URL(url.toString().split(token).join(encodeURIComponent(value)));
    } else {
      url.searchParams.set(key, value);
    }
  }
  return url.toString();
}

export function shortCode(length = 7): string {
  const alphabet = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

export function randomToken(bytes = 16): string {
  return randomBytes(bytes).toString("hex");
}

export function stableVisitorHash(parts: string[]): string {
  return createHash("sha256").update(parts.join("|")).digest("hex");
}

export function baseUrlForDomain(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}
