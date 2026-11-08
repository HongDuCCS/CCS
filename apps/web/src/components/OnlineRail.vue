<script setup lang="ts">
import { computed } from 'vue'
import type { OnlineUser } from '@/types'
import { generateAvatar } from '@/utils/avatar'

const props = withDefaults(
  defineProps<{
    users: OnlineUser[]
    total: number
    loaded?: boolean
  }>(),
  { loaded: false },
)

/** 固定 7 个槽位；不足 7 人时用 null 占位，保持框高不变 */
const VISIBLE_COUNT = 7

const slots = computed<(OnlineUser | null)[]>(() => {
  if (props.users.length >= VISIBLE_COUNT) return props.users
  return [
    ...props.users,
    ...Array.from({ length: VISIBLE_COUNT - props.users.length }, () => null),
  ]
})

const extra = computed(() => Math.max(0, props.total - VISIBLE_COUNT))

function avatarSrc(user: OnlineUser): string {
  return user.avatar || generateAvatar(user.username)
}

function onAvatarError(e: Event, username: string): void {
  const img = e.target as HTMLImageElement
  const fallback = generateAvatar(username)
  if (img.src !== fallback) img.src = fallback
}
</script>

<template>
  <div class="home-online">
    <div class="online-frame" :aria-busy="!loaded">
      <div v-if="loaded && !users.length" class="online-empty">暂无人活跃</div>

      <div v-else class="online-slots">
        <div v-for="(u, i) in slots" :key="u?.id ?? `blank-${i}`" class="online-slot">
          <router-link
            v-if="u && loaded"
            :to="`/user/${u.username}`"
            class="online-avatar"
            :title="u.nickname"
            :aria-label="u.nickname"
          >
            <img
              :src="avatarSrc(u)"
              alt=""
              loading="lazy"
              decoding="async"
              @error="onAvatarError($event, u.username)"
            />
          </router-link>
        </div>
      </div>

      <div v-if="loaded && extra > 0" class="online-extra">+{{ extra }}</div>
    </div>

    <span class="online-label">在线列表</span>
  </div>
</template>

<style scoped>
.home-online {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  width: 64px;
  pointer-events: auto;
}

/* 48px 框 + 4px 间距 + 12px 竖标签 = 64px */
.online-frame {
  display: flex;
  flex: 0 0 48px;
  flex-direction: column;
  width: 48px;
  border: 1px solid var(--border);
  border-radius: 0;
  background: var(--bg);
}

/* 固定 7 个 44px 槽位；超过 7 人时框内滚轮滚动，隐藏滚动条 */
.online-slots {
  display: flex;
  flex-direction: column;
  align-items: center;
  height: 308px; /* 7 × 44px */
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.online-slots::-webkit-scrollbar {
  display: none;
}

.online-slot {
  display: flex;
  flex: 0 0 44px;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 44px;
}

.online-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
}

.online-avatar img {
  display: block;
  width: 36px;
  height: 36px;
  border: 1px solid var(--border);
  border-radius: 50%;
  object-fit: cover;
  transition: border-color 0.15s ease;
}

.online-avatar:hover img {
  border-color: var(--accent);
}

/* 0 人时不渲染槽位，占位文字在原本放头像的区域里居中 */
.online-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 308px;
  padding: 0 6px;
  color: var(--text-3);
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1.7;
  text-align: center;
}

/* +N 固定在框底部，不随头像滚动 */
.online-extra {
  display: flex;
  flex: 0 0 24px;
  align-items: center;
  justify-content: center;
  height: 24px;
  border-top: 1px solid var(--border);
  color: var(--text-3);
  font-family: var(--font-mono);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

/* 框外右侧，中文正立竖排 */
.online-label {
  flex: 0 0 12px;
  width: 12px;
  padding-top: 2px;
  color: var(--text-3);
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1.2;
  letter-spacing: 0.08em;
  writing-mode: vertical-rl;
  text-orientation: upright;
  user-select: none;
}
</style>
