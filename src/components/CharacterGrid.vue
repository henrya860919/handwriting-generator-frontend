<script setup lang="ts">
import { Button } from '@/components/ui/button'
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area'

const props = defineProps<{
  chars: string[]
  current: string | null
  glyphs: Record<string, string>
}>()

const emit = defineEmits<{
  select: [c: string]
}>()
</script>

<template>
  <ScrollArea class="w-full whitespace-nowrap rounded-md border border-border bg-muted/30 p-2">
    <div class="flex w-max gap-1.5 pr-2">
      <Button
        v-for="c in props.chars"
        :key="c"
        type="button"
        variant="ghost"
        size="sm"
        class="h-9 min-w-9 px-2 font-mono text-sm"
        :class="[
          c === props.current ? 'bg-primary/15 ring-1 ring-primary/40' : '',
          props.glyphs[c] ? 'text-primary' : 'text-muted-foreground',
        ]"
        @click="emit('select', c)"
      >
        <span class="relative inline-flex items-center gap-1">
          {{ c }}
          <span
            v-if="props.glyphs[c]"
            class="inline-block size-1.5 rounded-full bg-primary"
            aria-label="已完成"
          />
        </span>
      </Button>
    </div>
    <ScrollBar orientation="horizontal" />
  </ScrollArea>
</template>
