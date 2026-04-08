<script setup lang="ts">
import { getStroke } from 'perfect-freehand'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { StrokePoint } from '@/composables/useStroke'
import { useStroke } from '@/composables/useStroke'
import {
  CANVAS_H,
  CANVAS_W,
  METRIC,
  getCjkGridLayout,
  getTracePlan,
  isCjkHandwritingTraceUpper,
} from '@/lib/canvas-metrics'

const props = defineProps<{
  currentChar: string
  /** 後端已儲存的 SVG path（與匯出用相同座標：Y 軸向上），顯示在筆跡下層 */
  savedPathD?: string
}>()

const emit = defineEmits<{
  strokeEnd: [svgPath: string]
}>()

const { mergeStrokes } = useStroke()

const firstCodePoint = computed(() => {
  const ch = [...props.currentChar][0] ?? ''
  return ch.codePointAt(0)
})

const isCjkWriting = computed(() => {
  const cp = firstCodePoint.value
  return cp !== undefined && isCjkHandwritingTraceUpper(cp)
})

const cjkGrid = computed(() => getCjkGridLayout())

const strokeOptions = {
  size: 16,
  thinning: 0.5,
  smoothing: 0.5,
  streamline: 0.5,
}

/** 排版參考線 + 右側小字說明 */
const guideLines = [
  { y: METRIC.ascender, color: '#7dd3fc', dashed: true, width: 1, label: '升部線 ascender' },
  { y: METRIC.capHeight, color: '#7dd3fc', dashed: true, width: 1, label: '大寫頂 cap height' },
  { y: METRIC.xHeight, color: '#4ade80', dashed: true, width: 1, label: 'x 字高 x-height' },
  { y: METRIC.baseline, color: '#52525b', dashed: false, width: 2, label: '基線 baseline' },
  { y: METRIC.descender, color: '#7dd3fc', dashed: true, width: 1, label: '降部線 descender' },
] as const

function traceFont(sizePx: number) {
  /** 拉丁描摹優先 Noto Sans，再退 Noto Sans TC（TC 的拉丁常與純拉丁度量略有差） */
  return `500 ${sizePx}px "Noto Sans", "Noto Sans TC", ui-sans-serif, sans-serif`
}

/** CJK 描摹：TC 在前，measureText 邊界與實際顯示一致 */
function traceFontCjk(sizePx: number) {
  return `500 ${sizePx}px "Noto Sans TC", "Noto Sans", ui-sans-serif, sans-serif`
}

/** 九宫格中心置中；字級以 bbox 塞進格內約 88% */
function fillCjkTraceGuide(c: CanvasRenderingContext2D, ch: string) {
  const { side, cx, cy } = getCjkGridLayout()
  const maxBox = side * 0.88
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'

  let lo = 12
  let hi = side * 1.25
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2
    c.font = traceFontCjk(mid)
    const m = c.measureText(ch)
    const asc = m.actualBoundingBoxAscent ?? mid * 0.48
    const desc = m.actualBoundingBoxDescent ?? mid * 0.48
    const w =
      m.actualBoundingBoxLeft != null && m.actualBoundingBoxRight != null
        ? m.actualBoundingBoxLeft + m.actualBoundingBoxRight
        : m.width
    const h = asc + desc
    if (w <= maxBox && h <= maxBox) lo = mid
    else hi = mid
  }

  const fontSize = lo
  c.font = traceFontCjk(fontSize)
  const m = c.measureText(ch)
  const asc = m.actualBoundingBoxAscent ?? fontSize * 0.48
  const desc = m.actualBoundingBoxDescent ?? fontSize * 0.48
  const y = cy + (asc - desc) / 2
  c.fillText(ch, cx, y)
}

const canvasRef = ref<HTMLCanvasElement | null>(null)
const ctx = ref<CanvasRenderingContext2D | null>(null)
const currentStroke = ref<StrokePoint[]>([])
const allStrokes = ref<StrokePoint[][]>([])
const drawing = ref(false)

function canvasCoords(e: PointerEvent) {
  const el = canvasRef.value
  if (!el) return { x: 0, y: 0 }
  const r = el.getBoundingClientRect()
  const x = ((e.clientX - r.left) / r.width) * CANVAS_W
  const y = ((e.clientY - r.top) / r.height) * CANVAS_H
  return { x, y }
}

function paintFrame() {
  const c = ctx.value
  if (!c) return
  c.clearRect(0, 0, CANVAS_W, CANVAS_H)

  const ch = [...props.currentChar][0] ?? ''
  if (ch) {
    c.save()
    c.globalAlpha = 0.08
    c.fillStyle = '#333'
    const cp = ch.codePointAt(0)
    const isCjk = cp !== undefined && isCjkHandwritingTraceUpper(cp)
    c.textAlign = 'center'
    if (isCjk) {
      fillCjkTraceGuide(c, ch)
    } else {
      c.textBaseline = 'alphabetic'
      const { fontSize } = getTracePlan(props.currentChar)
      c.font = traceFont(fontSize)
      c.fillText(ch, CANVAS_W / 2, METRIC.baseline)
    }
    c.restore()
  }

  c.fillStyle = '#111827'
  for (const strokePts of allStrokes.value) {
    drawStrokePoints(c, strokePts)
  }
  drawStrokePoints(c, currentStroke.value)
}

function drawStrokePoints(c: CanvasRenderingContext2D, points: StrokePoint[]) {
  if (points.length < 2) return
  const stroke = getStroke(
    points.map((p) => [p.x, p.y, p.pressure]),
    strokeOptions,
  )
  if (!stroke.length) return
  c.beginPath()
  c.moveTo(stroke[0][0], stroke[0][1])
  for (let i = 1; i < stroke.length; i++) {
    c.lineTo(stroke[i][0], stroke[i][1])
  }
  c.closePath()
  c.fill()
}

function startStroke(e: PointerEvent) {
  if (e.button !== 0) return
  const el = canvasRef.value
  if (!el) return
  el.setPointerCapture(e.pointerId)
  drawing.value = true
  currentStroke.value = []
  const { x, y } = canvasCoords(e)
  const pressure = e.pressure && e.pressure > 0 ? e.pressure : 0.5
  currentStroke.value.push({ x, y, pressure })
  paintFrame()
}

function continueStroke(e: PointerEvent) {
  if (!drawing.value) return
  e.preventDefault()
  const { x, y } = canvasCoords(e)
  const pressure = e.pressure && e.pressure > 0 ? e.pressure : 0.5
  currentStroke.value.push({ x, y, pressure })
  paintFrame()
}

function endStroke(e: PointerEvent) {
  if (!drawing.value) return
  const el = canvasRef.value
  if (el && el.hasPointerCapture(e.pointerId)) {
    el.releasePointerCapture(e.pointerId)
  }
  drawing.value = false
  if (currentStroke.value.length >= 2) {
    allStrokes.value.push([...currentStroke.value])
  }
  currentStroke.value = []
  paintFrame()
  const merged = mergeStrokes(allStrokes.value, CANVAS_H)
  emit('strokeEnd', merged)
}

function setupCanvas() {
  const el = canvasRef.value
  if (!el) return
  const dpr = window.devicePixelRatio || 1
  el.width = CANVAS_W * dpr
  el.height = CANVAS_H * dpr
  el.style.width = `${CANVAS_W}px`
  el.style.height = `${CANVAS_H}px`
  const c = el.getContext('2d')
  if (!c) return
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.value = c
  paintFrame()
  void document.fonts.ready.then(() => {
    if (ctx.value) paintFrame()
  })
}

function clearAll() {
  allStrokes.value = []
  currentStroke.value = []
  paintFrame()
  emit('strokeEnd', '')
}

function undoStroke() {
  allStrokes.value.pop()
  paintFrame()
  const merged = mergeStrokes(allStrokes.value, CANVAS_H)
  emit('strokeEnd', merged)
}

watch(
  () => props.currentChar,
  () => {
    allStrokes.value = []
    currentStroke.value = []
    nextTick(paintFrame)
  },
)

onMounted(() => {
  setupCanvas()
  window.addEventListener('resize', setupCanvas)
})

defineExpose({ clearAll, undoStroke })
</script>

<template>
  <div
    class="relative mx-auto w-full max-w-[400px] overflow-hidden rounded-lg border border-border bg-card shadow-sm"
    :style="{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }"
  >
    <!-- 拉丁：五線譜 + 右側說明；中文：九宮格實線 + 外圍出血虛線 -->
    <div
      v-if="!isCjkWriting"
      class="pointer-events-none absolute inset-0 z-0 select-none"
      aria-hidden="true"
    >
      <div
        v-for="(gl, i) in guideLines"
        :key="i"
        class="absolute right-0 left-0 h-0"
        :style="{ top: `${gl.y}px` }"
      >
        <div
          class="absolute right-0 left-0 box-border"
          :style="{
            borderTopWidth: `${gl.width}px`,
            borderTopStyle: gl.dashed ? 'dashed' : 'solid',
            borderTopColor: gl.color,
          }"
        />
        <span
          class="absolute top-0 right-1 z-[1] max-w-[min(46%,9rem)] -translate-y-1/2 rounded bg-card/85 px-0.5 text-right text-[9px] leading-tight text-muted-foreground shadow-sm backdrop-blur-[2px]"
        >
          {{ gl.label }}
        </span>
      </div>
    </div>

    <svg
      v-else
      class="pointer-events-none absolute inset-0 z-0 block h-full w-full select-none text-slate-400"
      :viewBox="`0 0 ${CANVAS_W} ${CANVAS_H}`"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <rect
        :x="cjkGrid.outerX"
        :y="cjkGrid.outerY"
        :width="cjkGrid.outerW"
        :height="cjkGrid.outerH"
        fill="none"
        stroke="currentColor"
        stroke-opacity="0.2"
        stroke-width="1"
        stroke-dasharray="5 6"
      />
      <rect
        :x="cjkGrid.gx"
        :y="cjkGrid.gy"
        :width="cjkGrid.side"
        :height="cjkGrid.side"
        fill="none"
        stroke="currentColor"
        stroke-opacity="0.42"
        stroke-width="1"
      />
      <g stroke="currentColor" stroke-opacity="0.38" stroke-width="1">
        <line
          v-for="n in [1, 2]"
          :key="'gv' + n"
          :x1="cjkGrid.gx + (cjkGrid.side * n) / 3"
          :y1="cjkGrid.gy"
          :x2="cjkGrid.gx + (cjkGrid.side * n) / 3"
          :y2="cjkGrid.gy + cjkGrid.side"
        />
        <line
          v-for="n in [1, 2]"
          :key="'gh' + n"
          :x1="cjkGrid.gx"
          :y1="cjkGrid.gy + (cjkGrid.side * n) / 3"
          :x2="cjkGrid.gx + cjkGrid.side"
          :y2="cjkGrid.gy + (cjkGrid.side * n) / 3"
        />
      </g>
    </svg>

    <svg
      v-if="savedPathD?.trim()"
      class="pointer-events-none absolute inset-0 z-[1] block h-full w-full"
      :viewBox="`0 0 ${CANVAS_W} ${CANVAS_H}`"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <g :transform="`translate(0,${CANVAS_H}) scale(1,-1)`">
        <path :d="savedPathD" fill="#111827" fill-opacity="0.42" fill-rule="nonzero" />
      </g>
    </svg>

    <canvas
      ref="canvasRef"
      class="relative z-[2] block w-full touch-none bg-transparent"
      :width="CANVAS_W"
      :height="CANVAS_H"
      @pointerdown="startStroke"
      @pointermove="continueStroke"
      @pointerup="endStroke"
      @pointercancel="endStroke"
    />
  </div>
</template>
