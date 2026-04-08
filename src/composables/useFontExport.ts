import opentype from 'opentype.js'
import svgPath from 'svgpath'
import { CANVAS_H, METRIC } from '@/lib/canvas-metrics'

const UPEM = 1000
/** canvas 邏輯高度 → unitsPerEm（1000/400 = 2.5） */
const CANVAS_TO_FONT = UPEM / CANVAS_H
/** 字母間最小留白（font units），與 advanceWidth 一併加在 maxX*2.5 後 */
const INTER_GLYPH_PADDING_FONT_UNITS = 100
const BASELINE_PATH_Y = CANVAS_H - METRIC.baseline

/**
 * hhea 與畫布輔助線解耦：採 UPEM=1000 拉丁字常見 typo ascender / descender（Google Fonts metrics 建議區間約 800 / −200），
 * 避免輔助線為描寫舒適內縮後，匯出字型行高與他牌字型不一致。
 */
const FONT_HHEA_ASCENDER = 800
const FONT_HHEA_DESCENDER = -200

function dToOpentypePath(d: string): InstanceType<typeof opentype.Path> {
  const p = new opentype.Path()
  svgPath(d)
    .abs()
    .iterate((seg, _i, sx, sy) => {
      const c = seg[0]
      if (c === 'M') p.moveTo(seg[1], seg[2])
      else if (c === 'L') p.lineTo(seg[1], seg[2])
      else if (c === 'H') p.lineTo(seg[1], sy)
      else if (c === 'V') p.lineTo(sx, seg[1])
      else if (c === 'C')
        p.bezierCurveTo(seg[1], seg[2], seg[3], seg[4], seg[5], seg[6])
      else if (c === 'Q') p.quadraticCurveTo(seg[1], seg[2], seg[3], seg[4])
      else if (c === 'Z' || c === 'z') p.closePath()
    })
  return p
}

/**
 * path 的 x 與 canvas 相同；y 為 pathY = CANVAS_H - canvasY。
 */
function pathMaxCanvasX(d: string): number {
  let maxX = 0
  svgPath(d.trim())
    .abs()
    .iterate((seg) => {
      const c = seg[0]
      if (c === 'M' || c === 'L' || c === 'T') {
        maxX = Math.max(maxX, seg[1] as number)
      } else if (c === 'H') {
        maxX = Math.max(maxX, seg[1] as number)
      } else if (c === 'C') {
        maxX = Math.max(maxX, seg[1] as number, seg[3] as number, seg[5] as number)
      } else if (c === 'Q') {
        maxX = Math.max(maxX, seg[1] as number, seg[3] as number)
      } else if (c === 'S') {
        maxX = Math.max(maxX, seg[1] as number, seg[3] as number)
      }
    })
  return maxX
}

function transformSvgD(d: string): { d2: string; advanceWidth: number } {
  const trimmed = d.trim()
  if (!trimmed) return { d2: '', advanceWidth: 500 }

  const maxX = pathMaxCanvasX(trimmed)
  const advanceWidth = Math.round(
    Math.min(UPEM * 1.5, Math.max(120, maxX * CANVAS_TO_FONT + INTER_GLYPH_PADDING_FONT_UNITS)),
  )

  /**
   * pathY = CANVAS_H - canvasY 時：
   *   fontX = canvasX * CANVAS_TO_FONT
   *   fontY = (pathY - BASELINE_PATH_Y) * CANVAS_TO_FONT = (baseline - canvasY) * CANVAS_TO_FONT
   * 兩軸都用「正」縮放，避免與 opentype.js / CFF 的 y 向上內部座標再疊一層反向而整字上下顛倒。
   */
  const d2 = svgPath(trimmed)
    .abs()
    .translate(0, -BASELINE_PATH_Y)
    .scale(CANVAS_TO_FONT, CANVAS_TO_FONT)
    .round(1)
    .toString()

  return { d2, advanceWidth }
}

/** OpenType name table 與 FontFace 需穩定 ASCII，避免中文專案名導致載入失敗 */
export function sanitizeFontFamilyKey(name: string, token: string): string {
  const hex = token.replace(/[^a-f0-9]/gi, '').slice(0, 12) || 'font'
  const ascii = name.replace(/[^\x20-\x7E]+/g, '').trim().slice(0, 24)
  const slug = ascii.replace(/[^\w-]+/g, '_').replace(/^_|_$/g, '') || 'Handwriting'
  return `HandUser_${slug}_${hex}`
}

export function buildHandwritingFont(
  glyphs: Record<string, string>,
  fontName: string,
  /** 若提供，OpenType / CSS 字型名稱用此 ASCII key（須與 FontFace 一致） */
  internalFamilyKey?: string,
) {
  const notdefGlyph = new opentype.Glyph({
    name: '.notdef',
    advanceWidth: 650,
    path: new opentype.Path(),
  })
  const spaceGlyph = new opentype.Glyph({
    name: 'space',
    unicode: 32,
    advanceWidth: 350,
    path: new opentype.Path(),
  })

  const handwritten: InstanceType<typeof opentype.Glyph>[] = []

  for (const [char, svgD] of Object.entries(glyphs)) {
    const { d2, advanceWidth } = transformSvgD(svgD)
    if (!d2) continue
    const path = dToOpentypePath(d2)
    const cp = char.codePointAt(0)
    if (cp === undefined) continue
    handwritten.push(
      new opentype.Glyph({
        name: `u${cp.toString(16)}`,
        unicode: cp,
        advanceWidth,
        path,
      }),
    )
  }

  const familyKey = (internalFamilyKey ?? sanitizeFontFamilyKey(fontName, 'local')).slice(0, 60)

  return new opentype.Font({
    familyName: familyKey,
    styleName: 'Regular',
    unitsPerEm: UPEM,
    ascender: FONT_HHEA_ASCENDER,
    descender: FONT_HHEA_DESCENDER,
    glyphs: [notdefGlyph, spaceGlyph, ...handwritten],
  })
}

export function exportFontDownload(
  glyphs: Record<string, string>,
  fontName: string,
  internalFamilyKey?: string,
) {
  const font = buildHandwritingFont(glyphs, fontName, internalFamilyKey)
  const safe = fontName.replace(/[^\w\u4e00-\u9fff\-]+/g, '_').slice(0, 80) || 'Handwriting'
  font.download(`${safe}.ttf`)
}

export function fontToArrayBuffer(font: InstanceType<typeof opentype.Font>) {
  return font.toArrayBuffer()
}
