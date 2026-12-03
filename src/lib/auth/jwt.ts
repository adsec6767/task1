import { SignJWT, jwtVerify } from "jose";

function getSecret(): Uint8Array {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) {
    throw new Error("JWT_SECRET must be set and at least 32 chars");
  }
  return new TextEncoder().encode(s);
}

const ISSUER = "tasksio";

export type TokenPayload = { sub: string; role: string; ver: number };

export async function signToken(p: TokenPayload): Promise<string> {
  const hours = Number(process.env.JWT_EXPIRES_HOURS ?? 12);
  return new SignJWT({ role: p.role, ver: p.ver })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(p.sub)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${hours}h`)
    .sign(getSecret());
}

export async function verifyToken(token: string): Promise<TokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), { issuer: ISSUER });
    if (typeof payload.sub !== "string") return null;
    return {
      sub: payload.sub,
      role: String(payload.role),
      ver: Number(payload.ver),
    };
  } catch {
    return null;
  }
}