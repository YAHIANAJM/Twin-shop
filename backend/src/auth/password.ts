import bcrypt from 'bcryptjs'
import { randomInt } from 'node:crypto'

export const MIN_PASSWORD = 10
export const hashPassword = (password: string) => bcrypt.hash(password, 12)

// No look-alike characters (0/O, 1/l/I) so a temporary password can be read out or typed without mistakes.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
export function temporaryPassword(length = 14) {
  return Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
}
