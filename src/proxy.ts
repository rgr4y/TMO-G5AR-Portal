import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

// Routes that require authentication
const protectedApiRoutes = [
  "/api/device-names",
  "/api/router/clients",
  "/api/router/cell",
  "/api/router/sim",
  "/api/router/ap",
  "/api/router/telemetry",
  "/api/router/reboot",
  "/api/router/survey",
  "/api/router/speedtest",
  "/api/router/admin-reset",
]

// Dashboard pages that require authentication
const protectedPages = [
  "/",
  "/devices",
  "/wifi",
  "/cell",
  "/history",
  "/survey",
  "/system",
]

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const authToken = request.cookies.get("auth_token")?.value
  const creds = request.cookies.get("router_creds")?.value

  // Authenticated if we have a token OR stored credentials to silently re-auth.
  const isAuthenticated = Boolean((authToken && authToken.length > 0) || (creds && creds.length > 0))

  // Check if it's a protected API route
  if (protectedApiRoutes.some((route) => pathname.startsWith(route))) {
    if (!isAuthenticated) {
      return NextResponse.json(
        { error: "Not authenticated" },
        { status: 401 }
      )
    }
  }

  // Check if it's a protected page
  if (protectedPages.includes(pathname)) {
    if (!isAuthenticated) {
      const loginUrl = new URL("/login", request.url)
      return NextResponse.redirect(loginUrl)
    }
  }

  // Redirect logged-in users away from login page
  if (pathname === "/login" && isAuthenticated) {
    const homeUrl = new URL("/", request.url)
    return NextResponse.redirect(homeUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    /*
     * Match only specific paths that need the proxy:
     * - / (home)
     * - /login
     * - /devices, /wifi, /cell, /system (dashboard pages)
     * - /api/router/* and /api/device-names (API routes)
     */
    "/",
    "/login",
    "/devices",
    "/wifi",
    "/cell",
    "/history",
    "/survey",
    "/system",
    "/api/router/:path*",
    "/api/device-names",
  ],
}
