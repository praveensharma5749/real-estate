import { NextResponse, type NextRequest } from "next/server";

// AUTH-010: pages of the app need a session; send visitors to login and back afterwards.
// The app layout also checks the session with the API (a cookie alone may have expired).
// ADM-001: admin pages need the separate admin session (cookie asid).
export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (path === "/admin" || path.startsWith("/admin/")) {
    if (path === "/admin/login" || req.cookies.has("asid")) return NextResponse.next();
    return NextResponse.redirect(new URL("/admin/login", req.url));
  }
  if (req.cookies.has("sid")) return NextResponse.next();
  const url = new URL("/login", req.url);
  url.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/dashboard/:path*", "/properties/:path*", "/account/:path*", "/link-chat", "/admin/:path*"] };
