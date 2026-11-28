import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: send visitors without a session cookie to the login page.
// Real permission checks happen on the server in every page and action (src/lib/permissions.ts).
export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has("serviceward_session");
  const isLogin = request.nextUrl.pathname === "/login";
  if (!hasSession && !isLogin) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|ico)$).*)"],
};
