/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 後端 API 根路徑，例如 `/api/v1` 或 `http://localhost:3004/api/v1` */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
