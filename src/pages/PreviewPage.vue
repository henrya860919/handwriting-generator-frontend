<script setup lang="ts">
import { isAxiosError } from 'axios'
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  buildHandwritingFont,
  exportFontDownload,
  fontToArrayBuffer,
  sanitizeFontFamilyKey,
} from '@/composables/useFontExport'
import { useProjectStore } from '@/stores/projectStore'

const props = defineProps<{
  token?: string
}>()

const route = useRoute()
const router = useRouter()
const store = useProjectStore()
const { fontName, glyphs } = storeToRefs(store)

const projectToken = computed(() => {
  const p = props.token
  if (typeof p === 'string' && p.length > 0) return p
  const t = route.params.token
  if (typeof t === 'string' && t.length > 0) return t
  if (Array.isArray(t) && typeof t[0] === 'string') return t[0]
  return ''
})

const previewText = ref('Hello 你好 123')
/** 預覽區字與字之間額外間距（px），不影響匯出的 .ttf */
const previewLetterSpacingPx = ref(0)

watch(previewLetterSpacingPx, (v) => {
  if (typeof v !== 'number' || Number.isNaN(v)) {
    previewLetterSpacingPx.value = 0
    return
  }
  const c = Math.min(80, Math.max(-20, v))
  if (c !== v) previewLetterSpacingPx.value = c
})

/** 拆成「非空白片段」與「空白片段」，字距只套在前者，避免 letter-spacing 擠掉空白鍵寬度 */
const previewSegments = computed(() => previewText.value.match(/\S+|\s+/g) ?? [])

function isWhitespaceOnly(s: string): boolean {
  return s.length > 0 && /^\s+$/.test(s)
}

const loadError = ref<string | null>(null)
const fontError = ref<string | null>(null)
const fontReady = ref(false)
const fontFamilyCss = ref('')

let objectUrl: string | null = null
let activeFace: FontFace | null = null

async function mountFont() {
  fontError.value = null
  fontReady.value = false
  fontFamilyCss.value = ''

  if (objectUrl) {
    URL.revokeObjectURL(objectUrl)
    objectUrl = null
  }
  if (activeFace) {
    try {
      document.fonts.delete(activeFace)
    } catch {
      /* ignore */
    }
    activeFace = null
  }

  const token = projectToken.value
  if (!token) {
    throw new Error('缺少專案 token')
  }

  const g = { ...glyphs.value }
  if (Object.keys(g).length === 0) {
    throw new Error('尚無任何筆跡資料，請先在手寫頁完成至少一個字元')
  }

  const displayName = fontName.value || 'Handwriting'
  const familyKey = sanitizeFontFamilyKey(displayName, token)

  const font = buildHandwritingFont(g, displayName, familyKey)
  const buf = fontToArrayBuffer(font)
  const blob = new Blob([buf], { type: 'font/ttf' })
  objectUrl = URL.createObjectURL(blob)
  const ff = new FontFace(familyKey, `url(${objectUrl})`)
  await ff.load()
  document.fonts.add(ff)
  activeFace = ff
  fontFamilyCss.value = familyKey
  fontReady.value = true
}

onMounted(async () => {
  loadError.value = null
  fontError.value = null

  if (!projectToken.value) {
    loadError.value = '網址不完整，缺少專案識別碼'
    return
  }

  try {
    await store.loadProject(projectToken.value)
  } catch (e) {
    if (isAxiosError(e)) {
      const st = e.response?.status
      loadError.value =
        st === 404
          ? '找不到此專案（token 可能錯誤或資料庫已重置）'
          : st != null
            ? `無法載入專案（HTTP ${st}）`
            : '無法連上後端，請確認 API 已啟動'
    } else {
      loadError.value = '無法載入專案'
    }
    console.error(e)
    return
  }

  try {
    await mountFont()
  } catch (e) {
    fontError.value =
      e instanceof Error ? e.message : '手寫字型檔建立或載入失敗（請開 F12 看主控台）'
    console.error(e)
  }
})

onBeforeUnmount(() => {
  if (objectUrl) URL.revokeObjectURL(objectUrl)
  if (activeFace) {
    try {
      document.fonts.delete(activeFace)
    } catch {
      /* ignore */
    }
  }
})

function download() {
  const token = projectToken.value
  const key = sanitizeFontFamilyKey(fontName.value || 'Handwriting', token || 'local')
  exportFontDownload({ ...glyphs.value }, fontName.value || 'Handwriting', key)
}

function back() {
  router.push({ name: 'project', params: { token: projectToken.value } })
}
</script>

<template>
  <div class="min-h-dvh bg-background px-4 py-10 text-foreground">
    <div class="mx-auto max-w-xl space-y-6">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 class="text-xl font-semibold">預覽你的字型</h1>
        <div class="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" :disabled="!projectToken" @click="back">返回書寫</Button>
          <Button variant="outline" size="sm" as-child>
            <RouterLink :to="{ name: 'projects' }">返回專案列表</RouterLink>
          </Button>
        </div>
      </div>

      <p v-if="loadError" class="text-sm text-destructive">{{ loadError }}</p>
      <p v-else-if="fontError" class="text-sm text-destructive">{{ fontError }}</p>

      <Card>
        <CardHeader>
          <CardTitle>試打文字</CardTitle>
          <CardDescription>
            使用剛產生的手寫字型即時顯示；未寫過的字元會用系統字型替補（例如英文專案打中文時）。
          </CardDescription>
        </CardHeader>
        <CardContent class="space-y-4">
          <div class="space-y-2">
            <Label for="pt">輸入文字</Label>
            <Input id="pt" v-model="previewText" autocomplete="off" />
          </div>
          <div class="space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <Label for="ls">預覽字距</Label>
              <div class="flex items-center gap-2">
                <Input
                  id="ls-num"
                  v-model.number="previewLetterSpacingPx"
                  type="number"
                  step="0.5"
                  class="h-8 w-20 text-right tabular-nums"
                  aria-label="預覽字距（像素）"
                  :min="-20"
                  :max="80"
                />
                <span class="text-xs text-muted-foreground tabular-nums">px</span>
              </div>
            </div>
            <input
              id="ls"
              v-model.number="previewLetterSpacingPx"
              type="range"
              min="-20"
              max="80"
              step="0.5"
              class="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-primary"
            />
            <p class="text-xs text-muted-foreground">
              僅調整預覽畫面上「同一串文字內」的字距；空白與換行維持原樣，不會被負字距吃掉。下載的 .ttf advance width 不變。
            </p>
          </div>
          <div
            class="min-h-[120px] whitespace-pre-wrap break-words rounded-md border border-border bg-muted/40 p-4 text-2xl leading-relaxed text-foreground"
            :style="{
              fontFamily: fontReady && fontFamilyCss ? `${fontFamilyCss}, ui-sans-serif, sans-serif` : undefined,
              fontSynthesis: 'none',
            }"
          >
            <template v-for="(seg, i) in previewSegments" :key="i">
              <span v-if="isWhitespaceOnly(seg)">{{ seg }}</span>
              <span v-else :style="{ letterSpacing: `${previewLetterSpacingPx}px` }">{{ seg }}</span>
            </template>
          </div>
          <Button :disabled="!fontReady" class="w-full sm:w-auto" @click="download">下載 .ttf</Button>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
