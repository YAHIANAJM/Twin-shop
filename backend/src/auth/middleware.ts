import type { NextFunction, Request, Response } from 'express'
import { type AccessClaims, type Role, verifyAccessToken } from './tokens'

declare module 'express-serve-static-core' {
  interface Request {
    user?: AccessClaims
  }
}

/** Requires "Authorization: Bearer <access token>". Sets req.user from the verified token. */
export function authenticateToken(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: { code: 'TOKEN_MISSING', message: 'Authentication token missing' } })
  }
  try {
    const { sub, code, email, name, role } = verifyAccessToken(header.slice(7))
    req.user = { sub, code, email, name, role }
    next()
  } catch (err) {
    const expired = (err as Error).name === 'TokenExpiredError'
    // The frontend reacts to TOKEN_EXPIRED by calling /api/auth/refresh once and retrying.
    return res.status(401).json({
      error: {
        code: expired ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID',
        message: expired ? 'Authentication token has expired' : 'Invalid authentication token',
      },
    })
  }
}

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, res: Response, next: NextFunction) =>
    req.user && roles.includes(req.user.role)
      ? next()
      : res.status(403).json({ error: { code: 'FORBIDDEN', message: 'You do not have access to this' } })
