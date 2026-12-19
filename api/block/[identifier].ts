import { handleVercel } from '../../server/vercel.js'

export default {
  fetch: (request: Request) => handleVercel(request),
}
