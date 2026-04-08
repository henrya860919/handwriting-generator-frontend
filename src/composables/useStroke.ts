import { getStroke } from 'perfect-freehand'

export type StrokePoint = { x: number; y: number; pressure: number }

const strokeOptions = {
  size: 16,
  thinning: 0.5,
  smoothing: 0.5,
  streamline: 0.5,
}

export function useStroke() {
  /**
   * pathY = canvasHeight - canvasY（數值愈大愈接近畫布上方），與 opentype.js Glyph 內部 y 向上慣例相容。
   * 匯出時 translate(-baselinePathY) 再 scale(2.5) 等價於 fontY = (baseline - canvasY) * 2.5。
   */
  function strokeToSvgPath(points: StrokePoint[], canvasHeight: number): string {
    if (points.length < 2) return ''
    const stroke = getStroke(
      points.map((p) => [p.x, p.y, p.pressure]),
      strokeOptions,
    )
    if (!stroke.length) return ''
    const flipped = stroke.map(([x, y]) => [x, canvasHeight - y] as [number, number])
    return (
      flipped.reduce((d, [x, y], i) => (i === 0 ? `M ${x} ${y}` : `${d} L ${x} ${y}`), '') +
      ' Z'
    )
  }

  function mergeStrokes(allStrokes: StrokePoint[][], canvasHeight: number): string {
    return allStrokes.map((s) => strokeToSvgPath(s, canvasHeight)).filter(Boolean).join(' ')
  }

  return { strokeToSvgPath, mergeStrokes }
}
