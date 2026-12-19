import { handleVercel } from '../../server/vercel.js'

// Indexed address intelligence uses the shared request handler.
export default {
  fetch: (request: Request) => handleVercel(request),
}
