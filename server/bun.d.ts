/** Minimal typing for the Bun APIs the API server uses (avoids global Bun types clashing with browser fetch typings). */
interface BunServer {
  stop(closeActiveConnections?: boolean): void
  requestIP(req: Request): { address: string; port: number } | null
}
declare const Bun: {
  serve(options: {
    port: number
    hostname?: string
    idleTimeout?: number
    maxRequestBodySize?: number
    fetch: (req: Request, server: BunServer) => Response | Promise<Response>
  }): BunServer
}
