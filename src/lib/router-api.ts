import { cookies } from "next/headers"

const DEFAULT_ROUTER_IP = "192.168.12.1"

export const AUTH_COOKIE = "auth_token"
export const CREDS_COOKIE = "router_creds"
export const ROUTER_IP_COOKIE = "router_ip"

// Long-lived so login persists for weeks. The gateway's own bearer token is
// short-lived, so we silently re-authenticate (see reauth) when it expires
// rather than tying the browser cookie lifetime to the gateway token.
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 30 // 30 days

export const cookieOptions = {
  httpOnly: true,
  secure: false, // Allow HTTP for local network access
  sameSite: "lax" as const,
  maxAge: COOKIE_MAX_AGE,
  path: "/",
}

export async function getRouterIp(): Promise<string> {
  const cookieStore = await cookies()
  return cookieStore.get(ROUTER_IP_COOKIE)?.value || DEFAULT_ROUTER_IP
}

export async function getAuthToken(): Promise<string> {
  const cookieStore = await cookies()
  const token = cookieStore.get(AUTH_COOKIE)?.value

  if (!token) {
    throw new Error("Not authenticated")
  }

  return token
}

// Store the gateway credentials so we can silently re-auth when the gateway
// token expires. httpOnly cookie: not readable by page JS. On this LAN portal
// (served over plain HTTP) this is the practical bar — treat host access as trust.
export async function storeCredentials(username: string, password: string): Promise<void> {
  const encoded = Buffer.from(JSON.stringify({ username, password })).toString("base64")
  ;(await cookies()).set(CREDS_COOKIE, encoded, cookieOptions)
}

async function getStoredCredentials(): Promise<{ username: string; password: string } | null> {
  const raw = (await cookies()).get(CREDS_COOKIE)?.value
  if (!raw) return null
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64").toString("utf-8"))
    if (typeof parsed?.username === "string" && typeof parsed?.password === "string") {
      return parsed
    }
  } catch {
    // fall through
  }
  return null
}

// Re-authenticate with the gateway using stored credentials, refresh the
// auth_token cookie, and return the fresh token. Throws "Not authenticated"
// if no credentials are stored or the gateway rejects them.
async function reauth(): Promise<string> {
  const creds = await getStoredCredentials()
  if (!creds) {
    throw new Error("Not authenticated")
  }

  const routerIp = await getRouterIp()
  const res = await fetch(`http://${routerIp}/TMI/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(creds),
  })

  const data = await res.json().catch(() => ({}))
  if (!data.auth?.token) {
    throw new Error("Not authenticated")
  }

  ;(await cookies()).set(AUTH_COOKIE, data.auth.token, cookieOptions)
  return data.auth.token
}

export async function routerFetch<T>(
  endpoint: string,
  options: { auth?: boolean; method?: string; body?: unknown } = {}
): Promise<T> {
  const { auth = false, method = "GET", body } = options
  const routerIp = await getRouterIp()

  const doFetch = (token?: string) => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    }
    if (token) {
      headers["Authorization"] = `Bearer ${token}`
    }
    return fetch(`http://${routerIp}${endpoint}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    })
  }

  let token: string | undefined
  if (auth) {
    // Use the existing token if present; otherwise mint one from stored creds.
    token = (await cookies()).get(AUTH_COOKIE)?.value
    if (!token) {
      token = await reauth()
    }
  }

  let response = await doFetch(token)

  // Gateway token expired mid-session: silently re-auth once and retry.
  if (auth && (response.status === 401 || response.status === 403)) {
    token = await reauth() // throws "Not authenticated" if creds are gone/invalid
    response = await doFetch(token)
  }

  if (!response.ok) {
    // Handle authentication errors from the gateway
    if (response.status === 401 || response.status === 403) {
      throw new Error("Not authenticated")
    }
    const error = await response.json().catch(() => ({}))
    throw new Error(error.result?.message || `Request failed: ${response.status}`)
  }

  // Handle empty responses (common for POST requests)
  const text = await response.text()
  if (!text) {
    return {} as T
  }

  return JSON.parse(text)
}

// API Types
export interface GatewayInfo {
  device: {
    hardwareVersion: string
    macId: string
    manufacturer: string
    model: string
    role: string
    serial: string
    softwareVersion: string
  }
  signal: {
    "5g": {
      antennaUsed: string
      bands: string[]
      bars: number
      cid: number
      gNBID: number
      rsrp: number
      rsrq: number
      rssi: number
      sinr: number
    }
    "4g"?: {
      antennaUsed: string
      bands: string[]
      bars: number
      cid: number
      eNBID: number
      rsrp: number
      rsrq: number
      rssi: number
      sinr: number
    }
    generic: {
      apn: string
      hasIPv6: boolean
      registration: string
    }
  }
  time: {
    localTime: number
    localTimeZone: string
    upTime: number
  }
}

export interface SignalInfo {
  signal: {
    "5g": {
      antennaUsed: string
      bands: string[]
      bars: number
      cid: number
      gNBID: number
      rsrp: number
      rsrq: number
      rssi: number
      sinr: number
    }
    generic: {
      apn: string
      hasIPv6: boolean
      registration: string
    }
  }
}

export interface CellInfo {
  cell: {
    "5g": {
      cqi: number
      ecgi: string
      sector: {
        antennaUsed: string
        bands: string[]
        bars: number
        cid: number
        gNBID: number
        rsrp: number
        rsrq: number
        rssi: number
        sinr: number
      }
    }
    generic: {
      apn: string
      hasIPv6: boolean
      registration: string
    }
    gps: {
      latitude: number
      longitude: number
    }
  }
}

export interface ClientInfo {
  clients: {
    "2.4ghz": Client[]
    "5.0ghz": Client[]
    "6.0ghz"?: Client[]
    ethernet: Client[]
    wifi: Client[]
  }
}

export interface Client {
  connected: boolean
  ipv4: string
  ipv6: string[]
  mac: string
  name: string
  signal?: number
}

export interface SimInfo {
  sim: {
    iccId: string
    imei: string
    imsi: string
    msisdn: string
    status: boolean
  }
}

export interface ApConfig {
  "2.4ghz": { isRadioEnabled: boolean }
  "5.0ghz": { isRadioEnabled: boolean }
  "6.0ghz"?: { isRadioEnabled: boolean }
  ssids: {
    "2.4ghzSsid": boolean
    "5.0ghzSsid": boolean
    "6.0ghzSsid"?: boolean
    encryptionMode: string
    encryptionVersion: string
    guest: boolean
    isBroadcastEnabled: boolean
    ssidName: string
    wpaKey: string
  }[]
}

export interface VersionInfo {
  version: number
}

// Combined telemetry response (cell + clients + sim in one call)
export interface TelemetryAll {
  cell: {
    "5g": {
      cqi: number
      ecgi: string
      sector: {
        antennaUsed: string
        bands: string[]
        bars: number
        cid: number
        gNBID: number
        rsrp: number
        rsrq: number
        rssi: number
        sinr: number
      }
    }
    generic: {
      apn: string
      hasIPv6: boolean
      registration: string
    }
    gps: {
      latitude: number
      longitude: number
    }
  }
  clients: {
    "2.4ghz": Client[]
    "5.0ghz": Client[]
    "6.0ghz"?: Client[]
    ethernet: Client[]
    wifi: Client[]
  }
  sim: {
    iccId: string
    imei: string
    imsi: string
    msisdn: string
    status: boolean
  }
}

// API Functions
export async function getGatewayInfo(): Promise<GatewayInfo> {
  return routerFetch<GatewayInfo>("/TMI/v1/gateway?get=all")
}

export async function getSignalInfo(): Promise<SignalInfo> {
  return routerFetch<SignalInfo>("/TMI/v1/gateway?get=signal")
}

export async function getCellInfo(): Promise<CellInfo> {
  return routerFetch<CellInfo>("/TMI/v1/network/telemetry?get=cell", { auth: true })
}

export async function getClients(): Promise<ClientInfo> {
  return routerFetch<ClientInfo>("/TMI/v1/network/telemetry?get=clients", { auth: true })
}

export async function getSimInfo(): Promise<SimInfo> {
  return routerFetch<SimInfo>("/TMI/v1/network/telemetry?get=sim", { auth: true })
}

export async function getApConfig(): Promise<ApConfig> {
  return routerFetch<ApConfig>("/TMI/v1/network/configuration/v2?get=ap", { auth: true })
}

export async function setApConfig(config: Partial<ApConfig>): Promise<void> {
  return routerFetch("/TMI/v1/network/configuration/v2?set=ap", {
    auth: true,
    method: "POST",
    body: config,
  })
}

export async function resetAdminCredentials(body: { usernameNew?: string; passwordNew?: string }): Promise<void> {
  return routerFetch("/TMI/v1/auth/admin/reset", {
    auth: true,
    method: "POST",
    body,
  })
}

export async function rebootGateway(): Promise<void> {
  return routerFetch("/TMI/v1/gateway/reset?set=reboot", {
    auth: true,
    method: "POST",
  })
}

export async function getVersion(): Promise<VersionInfo> {
  return routerFetch<VersionInfo>("/TMI/v1/version")
}

export async function getTelemetryAll(): Promise<TelemetryAll> {
  return routerFetch<TelemetryAll>("/TMI/v1/network/telemetry?get=all", { auth: true })
}

export interface Timeline {
  daysOfWeek: string[]
  startTime: string
  endTime: string
}

export interface DeviceSchedule {
  mac: string
  ban: boolean
  isEnabled: boolean
  timelines: Timeline[]
}

export interface ScheduleInfo {
  schedules: DeviceSchedule[]
}

export async function getSchedules(): Promise<ScheduleInfo> {
  return routerFetch<ScheduleInfo>("/TMI/v1/profile/schedules", { auth: true })
}

export async function setDeviceSchedule(schedule: DeviceSchedule): Promise<void> {
  return routerFetch("/TMI/v1/profile/schedules", {
    auth: true,
    method: "POST",
    body: schedule,
  })
}
