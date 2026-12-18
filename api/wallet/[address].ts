import { handleVercel } from '../../server/vercel.js'

// Same handler as the local server; the route is decided inside server/app.ts.
export default {
  fetch: (request: Request) => handleVercel(request),
}
