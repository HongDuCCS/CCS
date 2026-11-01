<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'

interface OutlineItem {
  level: number
  text: string
}

const props = withDefaults(
  defineProps<{
    items: OutlineItem[]
    activeIndex?: number
    proximityRadius?: number
    maxShift?: number
  }>(),
  {
    activeIndex: -1,
    proximityRadius: 96,
    maxShift: 8,
  },
)

const emit = defineEmits<{
  select: [index: number]
}>()

const rootRef = ref<HTMLElement | null>(null)
const listRef = ref<HTMLElement | null>(null)
const effects = ref<number[]>([])
const shift = ref(0)

/** 让当前项尽量落在视口竖直中部；只向上推，且给底部留空间 */
function updateShift() {
  const list = listRef.value
  if (!list) return

  const index = props.activeIndex
  if (index < 0 || index >= props.items.length) {
    shift.value = 0
    return
  }

  const el = list.children[index] as HTMLElement | undefined
  if (!el) return

  const rawTop = list.getBoundingClientRect().top - shift.value
  const centerY = window.innerHeight / 2
  const elCenter = el.offsetTop + el.offsetHeight / 2

  let s = centerY - rawTop - elCenter
  s = Math.min(0, s)

  const bottomKeep = 120
  const minShift = bottomKeep - rawTop - list.offsetHeight
  if (s < minShift) s = minShift

  shift.value = Math.min(0, s)
}

function handleMove(e: PointerEvent) {
  const root = rootRef.value
  const list = listRef.value
  if (!root || !list) return

  const rootRect = root.getBoundingClientRect()
  const y = e.clientY - rootRect.top

  effects.value = props.items.map((_, i) => {
    const el = list.children[i] as HTMLElement | undefined
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    const center = rect.top + rect.height / 2 - rootRect.top
    const p = Math.max(0, 1 - Math.abs(y - center) / props.proximityRadius)
    // smoothstep，接近时更柔和
    return p * p * (3 - 2 * p)
  })
}

function handleLeave() {
  effects.value = props.items.map(() => 0)
}

watch(() => props.activeIndex, () => nextTick(updateShift), { flush: 'post' })
watch(
  () => props.items.length,
  () => {
    effects.value = props.items.map(() => 0)
    nextTick(updateShift)
  },
  { flush: 'post' },
)

onMounted(() => {
  effects.value = props.items.map(() => 0)
  nextTick(updateShift)
})
</script>

<template>
  <nav
    ref="rootRef"
    class="outline"
    :style="`--ol-shift:${maxShift}px`"
    @pointermove="handleMove"
    @pointerleave="handleLeave"
  >
    <ul ref="listRef" class="ol-list" :style="{ transform: `translateY(${shift}px)` }">
      <li v-for="(item, i) in items" :key="i">
        <button
          type="button"
          class="ol-item"
          :class="{ active: i === activeIndex }"
          :style="`--level:${Math.min(item.level - 1, 3)};--effect:${(effects[i] ?? 0).toFixed(3)}`"
          :title="item.text"
          @click="emit('select', i)"
        >
          <span class="ol-label">{{ item.text }}</span>
        </button>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.outline {
  position: relative;
  min-width: 0;
}

.ol-list {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 2px;
  list-style: none;
  margin: 0;
  padding: 0;
  transition: transform 0.28s ease;
}

.ol-item {
  position: relative;
  display: flex;
  align-items: baseline;
  gap: 7px;
  width: 100%;
  border: none;
  background: none;
  padding: 4px 0 4px calc(var(--level) * 10px);
  text-align: left;
  cursor: pointer;
  color: color-mix(in srgb, var(--accent) calc(var(--effect) * 100%), var(--text-2));
  transform: translateX(calc(var(--effect) * var(--ol-shift)));
  transition: color 0.16s ease, transform 0.16s ease;
}

.ol-label {
  min-width: 0;
  font-family: var(--font-mono);
  font-size: 11.5px;
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ol-item.active {
  color: var(--accent);
  font-weight: 700;
}


</style>
