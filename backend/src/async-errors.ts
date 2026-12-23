// Express 4 does not catch a promise rejected inside an `async` route: Node then ends the whole server on the "unhandled rejection".
// This hands such an error to Express instead (a clean 500 answer), so one failed database call can never stop the API.
import Layer from 'express/lib/router/layer'

type Handle = (req: unknown, res: unknown, next: (err?: unknown) => void) => unknown
const proto = (Layer as unknown as { prototype: { handle_request: Handle } }).prototype
proto.handle_request = function (this: { handle: Handle }, req, res, next) {
  try {
    const out = this.handle(req, res, next) as Promise<unknown> | undefined
    if (out && typeof out.catch === 'function') out.catch(next)
  } catch (err) { next(err) }
} as Handle
