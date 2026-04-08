function trimTrailingSlash(s: string) {
  return s.replace(/\/+$/, '')
}

const raw = import.meta.env.VITE_API_BASE_URL as string | undefined

/**
 * 若只填後端 origin（例如 http://localhost:3004），自動補上 /api/v1，
 * 與 Express `app.use('/api/v1', …)` 對齊。
 * 已含路徑者（例如 …/api/v1 或自訂前綴）則原樣使用（僅去尾隨斜線）。
 */
function normalizeApiBase(input: string): string {
  const t = trimTrailingSlash(input.trim())
  if (/^https?:\/\/[^/]+$/i.test(t)) {
    return `${t}/api/v1`
  }
  return t
}

/**
 * 後端 API 根路徑（含版本前綴），勿加結尾斜線。
 * 例：`/api/v1`（本機預設，搭配 Vite proxy）或 `http://localhost:3004`（會正規化為 …/api/v1）
 */
export const apiBaseUrl =
  raw !== undefined && String(raw).trim() !== ''
    ? normalizeApiBase(String(raw))
    : '/api/v1'
