// Vercel entry: the compiled Express app (run `npm run build` first; Vercel does it). Every request path is rewritten here by vercel.json.
module.exports = require('../dist/app').default
