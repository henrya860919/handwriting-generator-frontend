<script setup lang="ts">
import { isAxiosError } from 'axios'
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { api } from '@/lib/api'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export type ProjectListItem = {
  id: number
  token: string
  fontName: string
  charSet: string
  createdAt: string
  updatedAt: string
  glyphCount: number
  charSetSize: number
}

function charSetLabel(key: string): string {
  if (key === 'en_basic') return '英文 + 數字（75）'
  if (key === 'zh_tw_700') return '繁體中文常用（700）'
  if (key === 'zh_700') return '簡體中文（舊專案，700）'
  return key
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('zh-TW', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

const loading = ref(true)
const err = ref<string | null>(null)
const deleteErr = ref<string | null>(null)
const deletingToken = ref<string | null>(null)
const projects = ref<ProjectListItem[]>([])

async function load() {
  loading.value = true
  err.value = null
  try {
    const res = await api.get<{ projects: ProjectListItem[] }>('/projects')
    projects.value = res.data.projects ?? []
  } catch (e) {
    if (isAxiosError(e)) {
      if (e.code === 'ERR_NETWORK' || e.message === 'Network Error') {
        err.value = '無法連上後端，請確認 handwriting-generator-backend 已啟動'
      } else if (e.response) {
        err.value = `載入失敗（HTTP ${e.response.status}）`
      } else {
        err.value = '載入失敗'
      }
    } else {
      err.value = '載入失敗'
    }
    console.error(e)
  } finally {
    loading.value = false
  }
}

async function removeProject(p: ProjectListItem) {
  deleteErr.value = null
  const ok = window.confirm(
    `確定要刪除專案「${p.fontName}」嗎？\n所有已儲存的筆跡會一併刪除，且無法復原。`,
  )
  if (!ok) return

  deletingToken.value = p.token
  try {
    await api.delete(`/projects/${p.token}`)
    projects.value = projects.value.filter((x) => x.token !== p.token)
  } catch (e) {
    if (isAxiosError(e)) {
      if (e.response?.status === 404) {
        deleteErr.value = '專案不存在或已被刪除'
        await load()
      } else if (e.code === 'ERR_NETWORK' || e.message === 'Network Error') {
        deleteErr.value = '無法連上後端，請稍後再試'
      } else {
        deleteErr.value = `刪除失敗（HTTP ${e.response?.status ?? '—'}）`
      }
    } else {
      deleteErr.value = '刪除失敗'
    }
    console.error(e)
  } finally {
    deletingToken.value = null
  }
}

onMounted(load)
</script>

<template>
  <div class="min-h-dvh bg-background px-4 py-10 text-foreground">
    <div class="mx-auto max-w-3xl space-y-6">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div class="space-y-1">
          <h1 class="text-2xl font-semibold tracking-tight">專案列表</h1>
          <p class="text-sm text-muted-foreground">
            依最近更新排序；點擊可繼續書寫或預覽匯出
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" :disabled="loading" @click="load">重新整理</Button>
          <Button as-child size="sm">
            <RouterLink to="/">建立新專案</RouterLink>
          </Button>
        </div>
      </div>

      <Alert v-if="err" variant="destructive">
        <AlertTitle>無法載入列表</AlertTitle>
        <AlertDescription>{{ err }}</AlertDescription>
      </Alert>

      <Alert v-if="deleteErr" variant="destructive">
        <AlertTitle>刪除專案失敗</AlertTitle>
        <AlertDescription>{{ deleteErr }}</AlertDescription>
      </Alert>

      <Card v-else-if="loading">
        <CardContent class="py-10 text-center text-sm text-muted-foreground">載入中…</CardContent>
      </Card>

      <Card v-else-if="projects.length === 0">
        <CardHeader>
          <CardTitle>尚無專案</CardTitle>
          <CardDescription>建立第一個手寫字型專案即可在此看到紀錄</CardDescription>
        </CardHeader>
        <CardContent>
          <Button as-child>
            <RouterLink to="/">建立專案</RouterLink>
          </Button>
        </CardContent>
      </Card>

      <ul v-else class="space-y-3">
        <li v-for="p in projects" :key="p.id">
          <Card class="transition-colors hover:bg-muted/40">
            <CardHeader class="gap-2 pb-2">
              <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div class="space-y-1">
                  <CardTitle class="text-lg">{{ p.fontName }}</CardTitle>
                  <CardDescription>
                    {{ charSetLabel(p.charSet) }} · 已寫 {{ p.glyphCount }} / {{ p.charSetSize }} 字
                  </CardDescription>
                </div>
                <div class="flex flex-wrap gap-2">
                  <Button as-child size="sm" variant="default">
                    <RouterLink :to="`/project/${p.token}`">書寫</RouterLink>
                  </Button>
                  <Button as-child size="sm" variant="outline">
                    <RouterLink :to="`/project/${p.token}/preview`">預覽</RouterLink>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    class="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    :disabled="deletingToken !== null"
                    @click="removeProject(p)"
                  >
                    {{ deletingToken === p.token ? '刪除中…' : '刪除' }}
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent class="pt-0 text-xs text-muted-foreground">
              更新：{{ formatDate(p.updatedAt) }}
            </CardContent>
          </Card>
        </li>
      </ul>
    </div>
  </div>
</template>
