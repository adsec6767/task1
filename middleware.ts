import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";

function getSecret(): Uint8Array {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error("JWT_SECRET missing in edge runtime");
  return new TextEncoder().encode(s);
}

// Public routes: auth, first-run setup, tracking redirects and advertiser postbacks.
const PUBLIC_PREFIXES = [
  "/login",
  "/setup",
  "/api/auth",
  "/api/bootstrap-owner",
  "/api/postback",
  "/go/",
  "/_next",
  "/favicon.ico",
];

function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // Non-browser clients such as signed postbacks/server jobs.
  const host = req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const method = req.method.toUpperCase();
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method) && pathname.startsWith("/api/")) {
    if (!sameOrigin(req)) {
      return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
    }
  }

  const token = req.cookies.get("tasksio_session")?.value;
  if (!token) return redirect(req);

  try {
    await jwtVerify(token, getSecret(), { issuer: "tasksio" });
    return NextResponse.next();
  } catch {
    return redirect(req);
  }
}

function redirect(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("from", req.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
