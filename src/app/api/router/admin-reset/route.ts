import { NextRequest, NextResponse } from "next/server"
import { AUTH_COOKIE, CREDS_COOKIE, resetAdminCredentials } from "@/lib/router-api"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    await resetAdminCredentials(body)
    const response = NextResponse.json({ success: true })
    // Password changed: drop the token and the now-stale stored credentials
    // so the user re-authenticates with the new password.
    response.cookies.delete(AUTH_COOKIE)
    response.cookies.delete(CREDS_COOKIE)
    return response
  } catch (error) {
    console.error("Admin reset API error:", error)
    if (error instanceof Error && error.message === "Not authenticated") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
    }
    return NextResponse.json(
      { error: "Failed to reset admin credentials" },
      { status: 500 }
    )
  }
}
