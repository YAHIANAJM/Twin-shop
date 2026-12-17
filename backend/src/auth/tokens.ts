import jwt, { type JwtPayload } from 'jsonwebtoken'
import { env } from '../config/env'

export type Role = 'director' | 'assistant'

/** What is written inside the access token. NEVER add the password (or its hash) here. */
export interface AccessClaims {
  sub: string // user id (uuid)
  code: string // USR-001 ... the id shown in the app
  email: string
  name: string // full name
  role: Role
}

export interface RefreshClaims {
  sub: string
  jti: string // = refresh_tokens.id
  fam: string // = refresh_tokens.family_id
}

/** Access token: short-lived, RS256 (private key signs, public key verifies). iat = creation date, exp = expiration. */
export function signAccessToken(claims: AccessClaims) {
  const token = jwt.sign(claims, env.PRIVATE_KEY, {
    algorithm: 'RS256',
    expiresIn: `${env.ACCESS_TOKEN_MINUTES}m`,
    issuer: env.JWT_ISSUER,
  })
  const { iat, exp } = jwt.decode(token) as JwtPayload
  return { token, issuedAt: new Date(iat! * 1000), expiresAt: new Date(exp! * 1000) }
}

export function verifyAccessToken(token: string) {
  return jwt.verify(token, env.PUBLIC_KEY, { algorithms: ['RS256'], issuer: env.JWT_ISSUER }) as JwtPayload & AccessClaims
}

/** Refresh token: long-lived, HS256 with its own secret. Only identifies a row in refresh_tokens. */
export function signRefreshToken(claims: RefreshClaims) {
  return jwt.sign(claims, env.REFRESH_TOKEN_SECRET, {
    algorithm: 'HS256',
    expiresIn: `${env.REFRESH_TOKEN_MINUTES}m`,
    issuer: env.JWT_ISSUER,
  })
}

export function verifyRefreshToken(token: string) {
  return jwt.verify(token, env.REFRESH_TOKEN_SECRET, { algorithms: ['HS256'], issuer: env.JWT_ISSUER }) as JwtPayload & RefreshClaims
}
