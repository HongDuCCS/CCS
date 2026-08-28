<script setup lang="ts">
import Icon from '@/components/Icon.vue'

const welcome = [
  '对计算机技术有真正的兴趣，愿意花时间钻研',
  '有互助精神，既愿意请教别人，也愿意帮助别人',
  '有动手的意愿，不满足于纸上谈兵',
]

const stop = [
  '对技术没有兴趣，只是来"挂个名"或"显得很酷"',
  '只索取不付出，从不参与讨论或帮助他人',
  '对技术本身无感，只喜欢炫耀或装腔作势',
]

const ways = [
  {
    icon: 'clipboard',
    title: '线上即时交流',
    desc: '日常在 QQ 频道和微信群中讨论技术问题、分享资源、解答疑惑。',
  },
  {
    icon: 'book',
    title: '知识沉淀平台',
    desc: '自建网站（HongDuCC）存放学习笔记、项目文档与经典问题解决方案，让知识可追溯、可复用。',
  },
  {
    icon: 'rocket',
    title: '项目协作',
    desc: '定期或不定期组织小型项目（硬件制作、软件开发、安全实验等），在实践中共同成长。',
  },
  {
    icon: 'users',
    title: '资源共享',
    desc: '收集整理好用的工具、镜像源、学习资料，降低每个人的学习成本。',
  },
]
</script>

<template>
  <div class="container narrow">
    <!-- Hero -->
    <section class="hero">
      <span class="hero-badge">关于 CCS</span>
      <h1 class="hero-title grad-text">洪都共创空间</h1>
      <p class="hero-sub">HONGDU CO-CREATE SPACE</p>
      <p class="hero-slogan">以技术会友，以共创致远</p>
    </section>

    <!-- 我们是什么 -->
    <section class="card block">
      <h2 class="block-title"><Icon name="user" :size="18" /> 我们是什么</h2>
      <p class="block-text">
        CCS 是一个由高中生自发组织的<strong>计算机科学互助社区</strong>。我们以「共创」为核心理念，
        聚集一群真正热爱技术的人，在互助中学习，在协作中创造。
      </p>
    </section>

    <!-- 核心 -->
    <section class="card block">
      <h2 class="block-title"><Icon name="pin" :size="18" /> 我们的核心</h2>
      <div class="core-grid">
        <div class="core-item">
          <span class="core-char">共</span>
          <h3>互助共进</h3>
          <p>
            遇到难题时有人一起讨论，掌握技能时愿意分享给他人。我们不提倡闭门造车，
            相信一群人能走得更远。
          </p>
        </div>
        <div class="core-item">
          <span class="core-char">创</span>
          <h3>动手创造</h3>
          <p>
            无论是写一个网站、造一辆小车，还是探索一个安全漏洞的原理，
            我们鼓励把想法变成现实。
          </p>
        </div>
      </div>
      <p class="block-text">
        我们关注的领域是<strong>计算机科学</strong>——涵盖编程、硬件、网络、安全、AI、运维等
        一切与计算机相关的方向。
      </p>
    </section>

    <!-- 加入门槛 -->
    <section class="card block">
      <h2 class="block-title"><Icon name="settings" :size="18" /> 加入门槛（邀请制）</h2>
      <p class="block-text">
        CCS 采用<strong>邀请制</strong>，只接受现有成员邀请加入。我们不追求规模，只寻找同频的人。
      </p>

      <div class="rule-grid">
        <div class="rule-card ok">
          <h3>符合这些特征的人，我们欢迎：</h3>
          <ul>
            <li v-for="(w, i) in welcome" :key="i">{{ w }}</li>
          </ul>
        </div>
        <div class="rule-card no">
          <h3>不符合这些特征的人，请止步：</h3>
          <ul>
            <li v-for="(s, i) in stop" :key="i">{{ s }}</li>
          </ul>
        </div>
      </div>
      <p class="rule-slogan">简单说：<strong>我们缺的是同路人，不缺观众。</strong></p>
    </section>

    <!-- 互助方式 -->
    <section class="card block">
      <h2 class="block-title"><Icon name="rocket" :size="18" /> 我们如何互助</h2>
      <div class="ways-grid">
        <div v-for="w in ways" :key="w.title" class="way-item">
          <span class="way-icon"><Icon :name="w.icon" :size="20" /></span>
          <div>
            <h3>{{ w.title }}</h3>
            <p>{{ w.desc }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- 加入方式 -->
    <section class="card block">
      <h2 class="block-title"><Icon name="arrowRight" :size="18" /> 加入方式</h2>
      <p class="block-text">
        如果你符合上述门槛，并且认识 CCS 的现有成员，可以请他们邀请你加入。
        暂时没有熟人也没关系，可以先关注我们的网站和公开内容，待时机成熟再申请。
      </p>
      <router-link to="/apply" class="btn btn-primary join-btn">
        <Icon name="arrowRight" :size="15" />
        去申请加入
      </router-link>
    </section>

    <!-- 标语 -->
    <section class="slogan-block">
      <p class="slogan-big">以技术会友</p>
      <p class="slogan-big">以共创致远</p>
    </section>
  </div>
</template>

<style scoped>
.narrow {
  max-width: 760px;
}

/* ── Hero ── */
.hero {
  text-align: center;
  padding: 44px 0 30px;
}

.hero-badge {
  display: inline-block;
  background: var(--brand-light);
  color: var(--brand);
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 3px;
  padding: 5px 16px;
  border-radius: 999px;
  margin-bottom: 18px;
}

.hero-title {
  font-size: 38px;
  font-weight: 800;
  letter-spacing: 4px;
  margin-bottom: 8px;
}

.hero-sub {
  color: var(--text-3);
  font-size: 13px;
  letter-spacing: 3px;
  margin-bottom: 16px;
}

.hero-slogan {
  font-size: 16px;
  color: var(--text-2);
  letter-spacing: 2px;
}

/* ── 区块 ── */
.block {
  padding: 26px 28px;
  margin-bottom: 18px;
}

.block-title {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 17px;
  font-weight: 800;
  margin-bottom: 14px;
  color: var(--brand);
}

.block-text {
  font-size: 14.5px;
  line-height: 1.9;
  color: var(--text-2);
}

.block-text strong {
  color: var(--text);
}

/* 核心 */
.core-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-bottom: 16px;
}

@media (max-width: 640px) {
  .core-grid {
    grid-template-columns: 1fr;
  }
}

.core-item {
  background: var(--bg-soft);
  border-radius: 12px;
  padding: 20px 22px;
}

.core-char {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: var(--brand);
  color: #fff;
  font-size: 20px;
  font-weight: 800;
  margin-bottom: 10px;
}

.core-item h3 {
  font-size: 15px;
  font-weight: 700;
  margin-bottom: 6px;
}

.core-item p {
  font-size: 13.5px;
  color: var(--text-2);
  line-height: 1.8;
}

/* 门槛 */
.rule-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin: 16px 0;
}

@media (max-width: 640px) {
  .rule-grid {
    grid-template-columns: 1fr;
  }
}

.rule-card {
  border-radius: 12px;
  padding: 18px 20px;
}

.rule-card h3 {
  font-size: 14px;
  font-weight: 700;
  margin-bottom: 10px;
}

.rule-card ul {
  padding-left: 18px;
  font-size: 13.5px;
  line-height: 1.9;
  color: var(--text-2);
}

.rule-card.ok {
  background: var(--success-bg);
  border: 1px solid rgba(22, 163, 74, 0.25);
}

.rule-card.ok h3 {
  color: var(--success);
}

.rule-card.no {
  background: var(--danger-bg);
  border: 1px solid rgba(220, 38, 38, 0.25);
}

.rule-card.no h3 {
  color: var(--danger);
}

.rule-slogan {
  font-size: 14.5px;
  color: var(--text-2);
}

.rule-slogan strong {
  color: var(--brand);
}

/* 互助方式 */
.ways-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

@media (max-width: 640px) {
  .ways-grid {
    grid-template-columns: 1fr;
  }
}

.way-item {
  display: flex;
  gap: 13px;
  background: var(--bg-soft);
  border-radius: 12px;
  padding: 16px 18px;
}

.way-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: var(--brand-light);
  color: var(--brand);
  flex-shrink: 0;
}

.way-item h3 {
  font-size: 14.5px;
  font-weight: 700;
  margin-bottom: 4px;
}

.way-item p {
  font-size: 13px;
  color: var(--text-2);
  line-height: 1.7;
}

/* 加入 */
.join-btn {
  margin-top: 16px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

/* 标语 */
.slogan-block {
  text-align: center;
  padding: 34px 0 10px;
}

.slogan-big {
  font-size: 26px;
  font-weight: 800;
  letter-spacing: 6px;
  background: linear-gradient(120deg, var(--brand), var(--navy-light));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  line-height: 1.6;
}
</style>
