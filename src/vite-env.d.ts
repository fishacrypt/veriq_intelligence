/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Public base URL of the VeriQ API for production builds, e.g. https://your-service.up.railway.app */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
