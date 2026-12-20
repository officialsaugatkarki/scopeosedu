import 'server-only'
import crypto from 'node:crypto'

export type LiveProviderKind = 'livekit' | 'jitsi' | 'custom_webrtc'

export type LiveTokenResult = {
  configured: boolean
  provider: LiveProviderKind
  serverUrl: string | null
  roomName: string
  token: string | null
  expiresInSeconds: number
  missingConfigMessage?: string
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
}

function signHs256Jwt(payload: Record<string, unknown>, secret: string): string {
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = base64Url(JSON.stringify(payload))
  const sig = base64Url(
    crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest()
  )
  return `${header}.${body}.${sig}`
}

/**
 * Generates a short-lived, server-signed meeting token without ever exposing API secrets to the client.
 * Explicitly reports missing credentials rather than mocking a fake video call connection.
 */
export function issueLiveClassroomToken(params: {
  provider: LiveProviderKind
  roomName: string
  identity: string
  displayName: string
  isHost: boolean
  canPublishMedia?: boolean
  expiresInSeconds?: number
}): LiveTokenResult {
  const ttl = params.expiresInSeconds ?? 7200
  const nowSec = Math.floor(Date.now() / 1000)

  if (params.provider === 'livekit') {
    const url = process.env.LIVEKIT_URL
    const apiKey = process.env.LIVEKIT_API_KEY
    const apiSecret = process.env.LIVEKIT_API_SECRET

    if (!url || !apiKey || !apiSecret) {
      return {
        configured: false,
        provider: 'livekit',
        serverUrl: null,
        roomName: params.roomName,
        token: null,
        expiresInSeconds: ttl,
        missingConfigMessage:
          'LiveKit credentials are not configured yet. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET on the server to enable real-time multi-party WebRTC audio/video.',
      }
    }

    const token = signHs256Jwt(
      {
        iss: apiKey,
        sub: params.identity,
        name: params.displayName,
        nbf: nowSec - 10,
        exp: nowSec + ttl,
        video: {
          room: params.roomName,
          roomJoin: true,
          canPublish: params.canPublishMedia !== false,
          canSubscribe: true,
          canPublishData: true,
          roomAdmin: params.isHost,
          roomRecord: params.isHost,
        },
      },
      apiSecret
    )

    return {
      configured: true,
      provider: 'livekit',
      serverUrl: url,
      roomName: params.roomName,
      token,
      expiresInSeconds: ttl,
    }
  }

  if (params.provider === 'jitsi') {
    const domain = process.env.JITSI_DOMAIN
    const appId = process.env.JITSI_APP_ID
    const appSecret = process.env.JITSI_APP_SECRET || process.env.JITSI_JWT_SECRET

    if (!domain) {
      return {
        configured: false,
        provider: 'jitsi',
        serverUrl: null,
        roomName: params.roomName,
        token: null,
        expiresInSeconds: ttl,
        missingConfigMessage:
          'Jitsi server domain is not configured. Set JITSI_DOMAIN (and optional JITSI_APP_ID / JITSI_APP_SECRET for signed rooms) on the server.',
      }
    }

    const token =
      appId && appSecret
        ? signHs256Jwt(
            {
              aud: 'jitsi',
              iss: appId,
              sub: domain,
              room: params.roomName,
              exp: nowSec + ttl,
              context: {
                user: {
                  id: params.identity,
                  name: params.displayName,
                  moderator: params.isHost ? 'true' : 'false',
                },
              },
            },
            appSecret
          )
        : null

    return {
      configured: true,
      provider: 'jitsi',
      serverUrl: `https://${domain}/${encodeURIComponent(params.roomName)}`,
      roomName: params.roomName,
      token,
      expiresInSeconds: ttl,
    }
  }

  return {
    configured: false,
    provider: params.provider,
    serverUrl: null,
    roomName: params.roomName,
    token: null,
    expiresInSeconds: ttl,
    missingConfigMessage:
      'Custom WebRTC signaling server is not configured. Select LiveKit or Jitsi in platform/institution settings and provide server credentials.',
  }
}

export function getLiveInfrastructureStatus() {
  return {
    livekitConfigured: Boolean(
      process.env.LIVEKIT_URL && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET
    ),
    jitsiConfigured: Boolean(process.env.JITSI_DOMAIN),
    emailProviderConfigured: Boolean(process.env.RESEND_API_KEY || process.env.SMTP_URL),
    smsProviderConfigured: Boolean(process.env.SMS_WEBHOOK_URL || process.env.TWILIO_ACCOUNT_SID),
  }
}
