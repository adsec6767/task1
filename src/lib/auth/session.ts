import { cookies } from "next/headers";
import { signToken, verifyToken, TokenPayload } from "./jwt";

export const COOKIE = "tasksio_session";

export async function setSessionCookie(p: TokenPayload) {
  const token = await signToken(p);
  cookies().set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: Number(process.env.JWT_EXPIRES_HOURS ?? 12) * 3600,
  });
}

export function clearSessionCookie() {
  cookies().set(COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}

export async function getSession(): Promise<TokenPayload | null> {
  const token = cookies().get(COOKIE)?.value;
  if (!token) return null;
  return verifyToken(token);
}