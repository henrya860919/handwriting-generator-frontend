/**
 * 手寫畫布邏輯座標（原點左上、y 向下；儲存 path 為 pathY = CANVAS_H - canvasY 供匯出）
 */
export const CANVAS_W = 400
export const CANVAS_H = 400

/**
 * 五條輔助線（y 向下，400×400）。
 *
 * **對照公開文件（不依先前手動表格）**：Google Fonts / OS/2 常見 UPEM=1000 拉丁字
 * 約為 typo ascender 800、descender −200、sCapHeight 約 650–750、sxHeight 約 450–550
 * （見 https://googlefonts.github.io/gf-guide/metrics.html 、font-converters 等整理）。
 * 若把「基線到各線」換算成 font units（×2.5），本組數值約為
 * 升部 728、大寫頂 618、x 字高 441、降部 −182，落在上述常見區間內。
 *
 * **畫布上**另留上下邊距（升部線不貼 y=0、降部線不貼 y=400），避免貼邊難描；
 * 比例在「可描區域高度」內維持 800:700:500:200 的相對關係。
 * 匯出 TTF 的 hhea 另在 useFontExport 固定為 800 / −200，與此處像素線條解耦。
 */
const METRIC_INSET_TOP = 24
const METRIC_INSET_BOTTOM = 12
const METRIC_BODY = CANVAS_H - METRIC_INSET_TOP - METRIC_INSET_BOTTOM // = 364，對應 1000 垂直單位

export const METRIC = {
  ascender: METRIC_INSET_TOP,
  capHeight: Math.round(METRIC_INSET_TOP + METRIC_BODY * 0.1),
  xHeight: Math.round(METRIC_INSET_TOP + METRIC_BODY * 0.3),
  baseline: Math.round(CANVAS_H - METRIC_INSET_BOTTOM - METRIC_BODY * 0.2),
  descender: CANVAS_H - METRIC_INSET_BOTTOM,
} as const

/** 大寫／拉丁描摹：cap height 線 → baseline（px） */
export const TRACE_UPPER_FONT_PX = METRIC.baseline - METRIC.capHeight

/** 小寫 a–z 統一：ascender 線 → baseline */
export const TRACE_LOWERCASE_FONT_PX = METRIC.baseline - METRIC.ascender

/** 小寫主體帶／標點 fallback：x-height 線 → baseline */
export const TRACE_NORMAL_FONT_PX = METRIC.baseline - METRIC.xHeight

/** 小寫 p/q/y：x-height 線 → descender（距離常與 cap→baseline 相近，字形比例不同） */
export const TRACE_LOWER_DEEP_PX = METRIC.descender - METRIC.xHeight

/** CJK 九宫格外框邊長（px），置中於畫布 */
export const CJK_GRID_SIDE_PX = 264

/**
 * 出血：九宫格「每邊」往外擴張 = 邊長 × 此比例（約 15%–20%）
 */
export const CJK_GRID_BLEED_RATIO = 0.175

export type CjkGridLayout = {
  gx: number
  gy: number
  side: number
  bleed: number
  outerX: number
  outerY: number
  outerW: number
  outerH: number
  cx: number
  cy: number
}

export function getCjkGridLayout(): CjkGridLayout {
  const side = CJK_GRID_SIDE_PX
  const bleed = side * CJK_GRID_BLEED_RATIO
  const gx = (CANVAS_W - side) / 2
  const gy = (CANVAS_H - side) / 2
  return {
    gx,
    gy,
    side,
    bleed,
    outerX: gx - bleed,
    outerY: gy - bleed,
    outerW: side + 2 * bleed,
    outerH: side + 2 * bleed,
    cx: gx + side / 2,
    cy: gy + side / 2,
  }
}

export const CHAR_TYPE = {
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  descender: 'gjpqyf',
  ascender: 'bdfhijklt',
  normal: 'acemnorsuvwxz',
} as const

export type CharTraceType = 'upper' | 'descender' | 'ascender' | 'normal'

/**
 * CJK 統漢、擴展、兼容區等：描摹字級與大寫英文相同（TRACE_UPPER_FONT_PX）。
 * 避免僅判斷 BMP 兩段而漏掉補充平面或兼容字形。
 */
export function isCjkHandwritingTraceUpper(cp: number): boolean {
  if (cp >= 0x4e00 && cp <= 0x9fff) return true
  if (cp >= 0x3400 && cp <= 0x4dbf) return true
  if (cp >= 0xf900 && cp <= 0xfaff) return true
  if (cp >= 0x2f800 && cp <= 0x2fa1f) return true
  if (cp >= 0x20000 && cp <= 0x2ebef) return true
  if (cp >= 0x30000 && cp <= 0x323af) return true
  return false
}

/**
 * 依單一拉丁字母分類（傳入字串時取第一個 code point；非表內字元會得到 `normal`）
 */
export function getCharType(char: string): CharTraceType {
  const s = [...char][0]
  if (!s) return 'normal'
  if (CHAR_TYPE.upper.includes(s)) return 'upper'
  if (CHAR_TYPE.descender.includes(s)) return 'descender'
  if (CHAR_TYPE.ascender.includes(s)) return 'ascender'
  return 'normal'
}

function traceFontSizeForLatinLower(ch: string): number {
  const s = [...ch][0] ?? ''
  if (!s || !/^[a-z]$/.test(s)) return TRACE_NORMAL_FONT_PX
  const kind = getCharType(ch)
  if (kind === 'normal') return TRACE_NORMAL_FONT_PX
  if (kind === 'ascender') return TRACE_LOWERCASE_FONT_PX
  if (kind === 'descender') {
    /** f/g/j 同時有明顯升／降部，字級與 bdfh… 一致以免超出畫布 */
    return 'fgj'.includes(s) ? TRACE_LOWERCASE_FONT_PX : TRACE_LOWER_DEEP_PX
  }
  return TRACE_NORMAL_FONT_PX
}

/**
 * Canvas 描摹字級：`textBaseline = 'alphabetic'` 時 y 用 METRIC.baseline。
 * 大寫 TRACE_UPPER；小寫依 x-height／升部／降部分檔；其餘走 traceLayoutForChar。
 * CJK 在 CharacterCanvas 以九宮格中心 + measureText 塞格；此處仍回傳 TRACE_UPPER 作非 CJK 路徑參考。
 */
export function getTracePlan(ch: string): { fontSize: number } {
  const s = [...ch][0] ?? ''
  if (!s) {
    return { fontSize: TRACE_NORMAL_FONT_PX }
  }

  const cp0 = s.codePointAt(0)
  if (cp0 !== undefined && isCjkHandwritingTraceUpper(cp0)) {
    return { fontSize: TRACE_UPPER_FONT_PX }
  }

  if (/^[a-z]$/.test(s)) {
    return { fontSize: traceFontSizeForLatinLower(ch) }
  }
  if (/^[A-Z]$/.test(s)) {
    return { fontSize: TRACE_UPPER_FONT_PX }
  }

  const layout = traceLayoutForChar(ch)
  return {
    fontSize: layout === 'upper' ? TRACE_UPPER_FONT_PX : TRACE_NORMAL_FONT_PX,
  }
}

/**
 * 描摹字排版（非拉丁字元／數字／標點等）
 * - upper：大寫帶、數字、中日韓單字等（頂對 cap、底對 baseline）
 * - lower：小寫無升部主體（頂對 x-height、底對 baseline）
 */
export type TraceLayout = 'upper' | 'lower'

export function traceLayoutForChar(ch: string): TraceLayout {
  const s = [...ch][0]
  if (!s) return 'upper'

  if (/^[A-Z]$/.test(s)) return 'upper'
  if (/^[a-z]$/.test(s)) return 'lower'
  if (/^[0-9]$/.test(s)) return 'upper'

  const cp = s.codePointAt(0)
  if (cp === undefined) return 'upper'

  if (isCjkHandwritingTraceUpper(cp)) {
    return 'upper'
  }

  if (cp >= 0xff00 && cp <= 0xffef) return 'lower'

  const lowerBandChars = new Set(
    ` .,;:!?'"()[]{}_-/@#&+=*~\`|<>^·…`.split(''),
  )
  if (lowerBandChars.has(s)) return 'lower'

  return 'upper'
}
