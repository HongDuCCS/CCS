<script setup lang="ts">
import Icon from '@/components/Icon.vue'
import GradualBlur from '@/components/GradualBlur.vue'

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
  <div class="container about">
    <!-- 页头 -->
    <header class="about-head">
      <span class="kicker">/// ABOUT CCS</span>
      <h1 class="about-title">以技术会友，以共创致远</h1>
      <p class="about-lead">
        CCS 是一个由高中生自发组织的计算机科学互助社区。我们以「共创」为核心理念，
        聚集一群真正热爱技术的人，在互助中学习，在协作中创造。
      </p>
    </header>

    <!-- 我们是什么 -->
    <section class="block">
      <h2 class="block-title">我们是什么</h2>
      <p class="block-text">
        CCS 是一个由高中生自发组织的<strong>计算机科学互助社区</strong>。我们以「共创」为核心理念，
        聚集一群真正热爱技术的人，在互助中学习，在协作中创造。
      </p>
    </section>

    <!-- 核心 -->
    <section class="block">
      <h2 class="block-title">我们的核心</h2>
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
    <section class="block">
      <h2 class="block-title">加入门槛（邀请制）</h2>
      <p class="block-text">
        CCS 采用<strong>邀请制</strong>，只接受现有成员邀请加入。我们不追求规模，只寻找同频的人。
      </p>

      <div class="rule-grid">
        <div class="rule ok">
          <h3>符合这些特征的人，我们欢迎</h3>
          <ul>
            <li v-for="(w, i) in welcome" :key="i">{{ w }}</li>
          </ul>
        </div>
        <div class="rule no">
          <h3>不符合这些特征的人，请止步</h3>
          <ul>
            <li v-for="(s, i) in stop" :key="i">{{ s }}</li>
          </ul>
        </div>
      </div>
      <p class="rule-slogan">简单说：<strong>我们缺的是同路人，不缺观众。</strong></p>
    </section>

    <!-- 互助方式 -->
    <section class="block">
      <h2 class="block-title">我们如何互助</h2>
      <div class="ways-grid">
        <div v-for="w in ways" :key="w.title" class="way-item">
          <span class="way-icon"><Icon :name="w.icon" :size="18" /></span>
          <div>
            <h3>{{ w.title }}</h3>
            <p>{{ w.desc }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- 加入方式 -->
    <section class="block">
      <h2 class="block-title">加入方式</h2>
      <p class="block-text">
        如果你符合上述门槛，并且认识 CCS 的现有成员，可以请他们邀请你加入。
        暂时没有熟人也没关系，可以先关注我们的网站和公开内容，待时机成熟再申请。
      </p>
      <router-link to="/apply" class="join-link">去申请加入 -></router-link>
    </section>

    <!-- 标语 -->
    <div class="slogan-block">
      <p class="slogan-big">以技术会友</p>
      <p class="slogan-big slogan-soft">以共创致远</p>
    </div>

    <!-- 页面底部渐隐模糊 -->
    <GradualBlur
      target="page"
      position="bottom"
      height="48px"
      :strength="2"
      :div-count="6"
      :z-index="40"
      curve="bezier"
      :exponential="true"
    />
  </div>
</template>

<style scoped>
.about {
  max-width: 900px;
  padding-top: 10px;
}

/* ── 页头 ── */
.about-head {
  padding-bottom: 36px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 64px;
}

.kicker {
  display: block;
  margin-bottom: 14px;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.2em;
  color: var(--accent);
}

.about-title {
  font-size: clamp(2.5rem, 4.2vw, 3.25rem);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: -0.02em;
  color: var(--text);
  margin-bottom: 20px;
}

.about-lead {
  max-width: 64ch;
  font-size: 15px;
  line-height: 1.9;
  color: var(--text-2);
}

/* ── 区块 ── */
.block {
  margin-bottom: 64px;
}

.block-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 24px;
  font-size: 30px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: -0.01em;
  color: var(--text);
}

.block-title::before {
  content: '>';
  font-family: var(--font-mono);
  font-weight: 700;
  color: var(--accent);
}

.block-text {
  max-width: 72ch;
  font-size: 15px;
  line-height: 1.9;
  color: var(--text-2);
}

.block-text strong {
  color: var(--text);
  font-weight: 700;
}

/* 核心 */
.core-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  margin-bottom: 28px;
}

.core-item {
  padding-top: 18px;
  border-top: 1px solid var(--border);
}

.core-char {
  display: block;
  margin-bottom: 10px;
  font-size: 40px;
  font-weight: 900;
  line-height: 1;
  color: var(--accent);
}

.core-item h3 {
  font-size: 18px;
  font-weight: 800;
  margin-bottom: 8px;
  color: var(--text);
}

.core-item p {
  font-size: 14px;
  line-height: 1.8;
  color: var(--text-2);
}

/* 门槛 */
.rule-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  margin: 28px 0;
}

.rule {
  padding-top: 18px;
  border-top: 1px solid var(--border);
}

.rule h3 {
  font-size: 15px;
  font-weight: 800;
  margin-bottom: 12px;
}

.rule.ok h3 {
  color: var(--accent);
}

.rule.no h3 {
  color: var(--danger);
}

.rule ul {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13.5px;
  line-height: 1.8;
  color: var(--text-2);
}

.rule li {
  position: relative;
  padding-left: 20px;
}

.rule li::before {
  position: absolute;
  left: 0;
  font-family: var(--font-mono);
  font-weight: 700;
}

.rule.ok li::before {
  content: '+';
  color: var(--accent);
}

.rule.no li::before {
  content: '-';
  color: var(--danger);
}

.rule-slogan {
  font-size: 15px;
  color: var(--text-2);
}

.rule-slogan strong {
  color: var(--text);
}

/* 互助方式 */
.ways-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px 32px;
}

.way-item {
  display: flex;
  gap: 14px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
}

.way-icon {
  flex-shrink: 0;
  color: var(--accent);
}

.way-item h3 {
  font-size: 16px;
  font-weight: 800;
  margin-bottom: 6px;
  color: var(--text);
}

.way-item p {
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--text-2);
}

/* 加入 */
.join-link {
  display: inline-block;
  margin-top: 20px;
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--accent);
}

.join-link:hover {
  text-decoration: underline;
}

/* 标语 */
.slogan-block {
  padding: 48px 0;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  text-align: center;
}

.slogan-big {
  font-size: clamp(2.25rem, 4vw, 3rem);
  font-weight: 900;
  line-height: 1.2;
  letter-spacing: 0.04em;
  color: var(--text);
}

.slogan-soft {
  color: var(--text-3);
}
</style>
