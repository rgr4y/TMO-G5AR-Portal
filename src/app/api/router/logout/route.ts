import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE, CREDS_COOKIE, ROUTER_IP_COOKIE } from "@/lib/router-api"

export async function POST() {
  // Clear all auth cookies. Must include the stored credentials, otherwise
  // silent re-auth would immediately mint a new token and defeat logout.
  const store = await cookies()
  for (const name of [AUTH_COOKIE, CREDS_COOKIE, ROUTER_IP_COOKIE]) {
    store.set(name, "", {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      maxAge: 0,
      path: "/",
    })
  }

  return NextResponse.json({ success: true })
}
