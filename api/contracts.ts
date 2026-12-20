import { handleVercel } from '../server/vercel.js'

// Verified contract directory search uses the shared request handler.
export default {
  fetch: (request: Request) => handleVercel(request),
}
