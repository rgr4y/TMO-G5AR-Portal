import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE, ROUTER_IP_COOKIE, cookieOptions, storeCredentials } from "@/lib/router-api"

const DEFAULT_ROUTER_IP = "192.168.12.1"

export async function POST(request: Request) {
  try {
    const { username, password, routerIp } = await request.json()
    const ip = routerIp || DEFAULT_ROUTER_IP

    const response = await fetch(`http://${ip}/TMI/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    })

    const data = await response.json()

    if (data.auth?.token) {
      const cookieStore = await cookies()
      // Persist login for weeks. The gateway token itself is short-lived, so we
      // also store the credentials and silently re-auth when it expires
      // (see reauth in router-api.ts). Cookie lifetime is fixed, not tied to
      // the gateway token's expiration.
      cookieStore.set(AUTH_COOKIE, data.auth.token, cookieOptions)

      // Store credentials (httpOnly) for silent re-authentication
      await storeCredentials(username, password)

      // Store router IP in cookie for other API routes
      cookieStore.set(ROUTER_IP_COOKIE, ip, cookieOptions)

      return NextResponse.json({ success: true })
    } else {
      return NextResponse.json(
        { success: false, error: data.result?.message || "Invalid credentials" },
        { status: 401 }
      )
    }
  } catch (error) {
    console.error("Login error:", error)
    return NextResponse.json(
      { success: false, error: "Connection failed" },
      { status: 500 }
    )
  }
}
