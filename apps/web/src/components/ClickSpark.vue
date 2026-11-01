<template>
  <div ref="containerRef" style="position: relative; width: 100%; height: 100%" @click="handleClick">
    <canvas
      ref="canvasRef"
      style="position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none"
    />

    <slot />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

interface Spark {
  x: number
  y: number
  angle: number
  startTime: number
}

interface Props {
  sparkColor?: string
  sparkSize?: number
  sparkRadius?: number
  sparkCount?: number
  duration?: number
  easing?: 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out'
  extraScale?: number
}

const props = withDefaults(defineProps<Props>(), {
  sparkColor: '#5f80ff',
  sparkSize: 10,
  sparkRadius: 15,
  sparkCount: 8,
  duration: 400,
  easing: 'ease-out',
  extraScale: 1.0,
})

const containerRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const sparks = ref<Spark[]>([])

let animationId: number | null = null
let resizeObserver: ResizeObserver | null = null
let resizeTimeout: ReturnType<typeof setTimeout> | undefined

const easeFunc = (t: number) => {
  switch (props.easing) {
    case 'linear':
      return t
    case 'ease-in':
      return t * t
    case 'ease-in-out':
      return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t
    default:
      return t * (2 - t)
  }
}

/** 支持传入 var(--accent)，在绘制时解析成实际颜色，跟随亮/暗主题 */
function resolveColor(value: string): string {
  const v = value.trim()
  if (!v.startsWith('var(') || !v.endsWith(')')) return v
  const name = v.slice(4, -1).trim()
  if (typeof window === 'undefined') return '#5f80ff'
  const resolved = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return resolved || '#5f80ff'
}

const resizeCanvas = () => {
  const canvas = canvasRef.value
  if (!canvas) return
  const parent = canvas.parentElement
  if (!parent) return
  const { width, height } = parent.getBoundingClientRect()
  const w = Math.round(width)
  const h = Math.round(height)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
}

const handleResize = () => {
  clearTimeout(resizeTimeout)
  resizeTimeout = setTimeout(resizeCanvas, 100)
}

const draw = (timestamp: number) => {
  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (!ctx || !canvas) {
    animationId = null
    return
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const color = resolveColor(props.sparkColor)

  sparks.value = sparks.value.filter((spark) => {
    const elapsed = timestamp - spark.startTime
    if (elapsed >= props.duration) return false

    const progress = elapsed / props.duration
    const eased = easeFunc(progress)
    const distance = eased * props.sparkRadius * props.extraScale
    const lineLength = props.sparkSize * (1 - eased)

    const x1 = spark.x + distance * Math.cos(spark.angle)
    const y1 = spark.y + distance * Math.sin(spark.angle)
    const x2 = spark.x + (distance + lineLength) * Math.cos(spark.angle)
    const y2 = spark.y + (distance + lineLength) * Math.sin(spark.angle)

    ctx.strokeStyle = color
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()

    return true
  })

  // 没有火花时停止 rAF，避免常驻绘制循环
  animationId = sparks.value.length ? requestAnimationFrame(draw) : null
}

const startLoop = () => {
  if (animationId !== null) return
  animationId = requestAnimationFrame(draw)
}

const handleClick = (e: MouseEvent) => {
  const canvas = canvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  const x = e.clientX - rect.left
  const y = e.clientY - rect.top
  const now = performance.now()

  for (let i = 0; i < props.sparkCount; i++) {
    sparks.value.push({
      x,
      y,
      angle: (2 * Math.PI * i) / props.sparkCount,
      startTime: now,
    })
  }

  startLoop()
}

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  const parent = canvas.parentElement
  if (!parent) return

  resizeObserver = new ResizeObserver(handleResize)
  resizeObserver.observe(parent)
  resizeCanvas()
})

onUnmounted(() => {
  resizeObserver?.disconnect()
  clearTimeout(resizeTimeout)
  if (animationId !== null) cancelAnimationFrame(animationId)
})
</script>
