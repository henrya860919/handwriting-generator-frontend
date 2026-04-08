<script setup lang="ts">
import { isAxiosError } from 'axios'
import { ref } from 'vue'
import { api } from '@/lib/api'
import { RouterLink, useRouter } from 'vue-router'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'

const router = useRouter()
const fontName = ref('')
const charSet = ref<'en_basic' | 'zh_tw_700'>('zh_tw_700')
const loading = ref(false)
const err = ref<string | null>(null)
const createdUrl = ref<string | null>(null)

async function submit() {
  err.value = null
  createdUrl.value = null
  if (!fontName.value.trim()) {
    err.value = '請輸入字型名稱'
    return
  }
  loading.value = true
  try {
    const res = await api.post<{ token: string }>('/projects', {
      fontName: fontName.value.trim(),
      charSet: charSet.value,
    })
    const path = `/project/${res.data.token}`
    createdUrl.value = `${window.location.origin}${path}`
    await router.push(path)
  } catch (e) {
    if (isAxiosError(e)) {
      if (e.code === 'ERR_NETWORK' || e.message === 'Network Error') {
        err.value = '無法連上後端，請在 handwriting-generator-backend 執行 npm run dev（預設埠 3004）'
      } else if (e.response) {
        err.value = `建立失敗（HTTP ${e.response.status}），請確認 API 位址為 …/api/v1`
      } else {
        err.value = '建立失敗，請確認後端已啟動且資料庫就緒'
      }
    } else {
      err.value = '建立失敗，請確認後端已啟動且資料庫就緒'
    }
    console.error(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="min-h-dvh bg-background px-4 py-10 text-foreground">
    <div class="mx-auto max-w-lg space-y-6">
      <div class="space-y-3 text-center">
        <div class="space-y-1">
          <h1 class="text-2xl font-semibold tracking-tight">手寫字型產生器</h1>
          <p class="text-sm text-muted-foreground">建立專案後請將網址加入書籤，即可跨裝置繼續書寫</p>
        </div>
        <Button as-child variant="outline" size="sm">
          <RouterLink to="/projects">專案列表</RouterLink>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>新專案</CardTitle>
          <CardDescription>輸入字型名稱並選擇字元集</CardDescription>
        </CardHeader>
        <CardContent class="space-y-6">
          <div class="space-y-2">
            <Label for="fn">字型名稱</Label>
            <Input id="fn" v-model="fontName" placeholder="例如：我的隨手字" autocomplete="off" />
          </div>

          <div class="space-y-3">
            <Label>字元集</Label>
            <RadioGroup v-model="charSet" class="grid gap-3">
              <div class="flex items-center gap-3">
                <RadioGroupItem id="en" value="en_basic" />
                <Label for="en" class="cursor-pointer font-normal">英文 + 數字（75 字）</Label>
              </div>
              <div class="flex items-center gap-3">
                <RadioGroupItem id="zh" value="zh_tw_700" />
                <Label for="zh" class="cursor-pointer font-normal"
                  >繁體中文常用（700 字，由簡體頻表經 OpenCC 轉臺灣繁體）</Label
                >
              </div>
            </RadioGroup>
          </div>

          <Alert v-if="err" variant="destructive">
            <AlertTitle>無法建立</AlertTitle>
            <AlertDescription>{{ err }}</AlertDescription>
          </Alert>
        </CardContent>
        <CardFooter class="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button :disabled="loading" class="w-full sm:w-auto" @click="submit">
            {{ loading ? '建立中…' : '開始建立' }}
          </Button>
        </CardFooter>
      </Card>

      <Alert v-if="createdUrl">
        <AlertTitle>請儲存此網址</AlertTitle>
        <AlertDescription class="break-all font-mono text-xs">{{ createdUrl }}</AlertDescription>
      </Alert>
    </div>
  </div>
</template>
