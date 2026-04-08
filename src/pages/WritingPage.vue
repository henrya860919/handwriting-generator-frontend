<script setup lang="ts">
import { isAxiosError } from 'axios'
import { storeToRefs } from 'pinia'
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import CharacterCanvas from '@/components/CharacterCanvas.vue'
import CharacterGrid from '@/components/CharacterGrid.vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { useProjectStore } from '@/stores/projectStore'

const props = defineProps<{
  token?: string
}>()

const route = useRoute()
const router = useRouter()

const projectToken = computed(() => {
  const p = props.token
  if (typeof p === 'string' && p.length > 0) return p
  const t = route.params.token
  if (typeof t === 'string' && t.length > 0) return t
  if (Array.isArray(t) && typeof t[0] === 'string') return t[0]
  return ''
})
const store = useProjectStore()
const { fontName, charSet, glyphs, currentChar, isSaving, saveError, progress, isCompleted } =
  storeToRefs(store)

const canvasRef = ref<InstanceType<typeof CharacterCanvas> | null>(null)
const loadError = ref<string | null>(null)

const pct = computed(() => {
  if (!charSet.value.length) return 0
  return Math.round((Object.keys(glyphs.value).length / charSet.value.length) * 100)
})

onMounted(async () => {
  loadError.value = null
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
          ? '找不到此專案'
          : st != null
            ? `無法載入專案（HTTP ${st}）`
            : '無法連上後端'
    } else {
      loadError.value = '找不到專案或無法載入，請檢查網址與後端'
    }
    console.error(e)
  }
})

async function onStrokeEnd(svgPath: string) {
  if (!currentChar.value) return
  if (!svgPath.trim()) {
    await store.deleteGlyph(currentChar.value)
    return
  }
  await store.saveGlyph(currentChar.value, svgPath)
}

async function clearCanvas() {
  if (!currentChar.value) return
  await store.deleteGlyph(currentChar.value)
  canvasRef.value?.clearAll()
}

function undoLastStroke() {
  canvasRef.value?.undoStroke()
}

function goPreview() {
  router.push({ name: 'preview', params: { token: projectToken.value } })
}
</script>

<template>
  <div class="min-h-dvh bg-background px-3 py-6 text-foreground md:px-6">
    <div class="mx-auto flex max-w-3xl flex-col gap-4">
      <Alert>
        <AlertTitle>跨裝置繼續</AlertTitle>
        <AlertDescription class="break-all text-xs">
          請將此頁網址加入書籤：{{ $route.fullPath }}
        </AlertDescription>
      </Alert>

      <header class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p class="text-sm text-muted-foreground">字型</p>
          <p class="text-lg font-semibold">{{ fontName || '…' }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" as-child>
            <RouterLink :to="{ name: 'projects' }">返回專案列表</RouterLink>
          </Button>
          <span class="text-sm text-muted-foreground">進度：{{ progress }}</span>
          <span v-if="isSaving" class="text-sm text-muted-foreground">儲存中…</span>
          <span v-else-if="saveError" class="text-sm text-destructive">{{ saveError }}</span>
          <span v-else class="text-sm text-muted-foreground">已儲存 ✓</span>
          <Button variant="secondary" size="sm" :disabled="!isCompleted" @click="goPreview">
            預覽與下載
          </Button>
        </div>
      </header>

      <Progress :model-value="pct" class="h-2" />

      <p v-if="loadError" class="text-sm text-destructive">{{ loadError }}</p>

      <CharacterGrid
        :chars="charSet"
        :current="currentChar"
        :glyphs="glyphs"
        @select="store.selectChar"
      />

      <CharacterCanvas
        v-if="currentChar"
        ref="canvasRef"
        :current-char="currentChar"
        :saved-path-d="glyphs[currentChar] ?? ''"
        @stroke-end="onStrokeEnd"
      />

      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" :disabled="!currentChar" @click="clearCanvas">
            清除此字
          </Button>
          <Button variant="outline" size="sm" :disabled="!currentChar" @click="undoLastStroke">
            上一筆
          </Button>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" @click="store.prevChar">上一個</Button>
          <Button size="sm" @click="store.nextChar">下一個</Button>
        </div>
      </div>
    </div>
  </div>
</template>
