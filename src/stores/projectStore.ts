import { defineStore } from 'pinia'
import { api } from '@/lib/api'

export const useProjectStore = defineStore('project', {
  state: () => ({
    token: null as string | null,
    projectId: null as number | null,
    fontName: '',
    charSetKey: '' as string,
    charSet: [] as string[],
    glyphs: {} as Record<string, string>,
    currentChar: null as string | null,
    isSaving: false,
    saveError: null as string | null,
  }),

  getters: {
    completedCount: (s) => Object.keys(s.glyphs).length,
    totalCount: (s) => s.charSet.length,
    progress: (s) => `${Object.keys(s.glyphs).length} / ${s.charSet.length}`,
    isCompleted: (s) => s.charSet.length > 0 && s.charSet.every((c) => Boolean(s.glyphs[c])),
  },

  actions: {
    async loadProject(token: string) {
      const res = await api.get<{
        projectId: number
        fontName: string
        charSetKey: string
        charSet: string[]
        glyphs: Record<string, string>
      }>(`/projects/${token}`)
      this.token = token
      this.projectId = res.data.projectId
      this.fontName = res.data.fontName
      this.charSetKey = res.data.charSetKey
      this.charSet = res.data.charSet
      this.glyphs = { ...res.data.glyphs }
      this.currentChar =
        this.charSet.find((c) => !this.glyphs[c]) ?? this.charSet[0] ?? null
      this.saveError = null
    },

    async saveGlyph(character: string, svgPathStr: string) {
      if (!this.token) return
      this.isSaving = true
      this.saveError = null
      try {
        await api.put(`/projects/${this.token}/glyphs`, {
          character,
          svgPath: svgPathStr,
        })
        this.glyphs[character] = svgPathStr
      } catch (e) {
        this.saveError = '儲存失敗，請檢查網路或稍後重試'
        console.error(e)
      } finally {
        this.isSaving = false
      }
    },

    async deleteGlyph(character: string) {
      if (!this.token) return
      try {
        await api.delete(
          `/projects/${this.token}/glyphs/${encodeURIComponent(character)}`,
        )
        delete this.glyphs[character]
      } catch (e) {
        this.saveError = '刪除失敗'
        console.error(e)
      }
    },

    nextChar() {
      if (!this.currentChar) return
      const idx = this.charSet.indexOf(this.currentChar)
      this.currentChar = this.charSet[idx + 1] ?? this.currentChar
    },

    prevChar() {
      if (!this.currentChar) return
      const idx = this.charSet.indexOf(this.currentChar)
      this.currentChar = this.charSet[idx - 1] ?? this.currentChar
    },

    selectChar(c: string) {
      if (this.charSet.includes(c)) this.currentChar = c
    },
  },
})
