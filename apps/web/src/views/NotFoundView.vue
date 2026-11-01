<template>
  <div class="container notfound">
    <div class="nf-head">
      <span class="kicker">/// 404 NOT FOUND</span>
      <h1 class="nf-title"><span class="prompt">></span> 页面走丢了</h1>
      <p class="nf-text">这个页面不存在，可能已经被移动或删除。</p>
      <router-link to="/" class="nf-link">返回首页 -></router-link>
    </div>
  </div>
</template>

<style scoped>
.notfound {
  max-width: 760px;
  padding-top: 40px;
}

.nf-head {
  padding-bottom: 32px;
  border-bottom: 1px solid var(--border);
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

.nf-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 48px;
  font-weight: 900;
  line-height: 1;
  letter-spacing: -0.02em;
  color: var(--text);
  margin-bottom: 18px;
}

.nf-title .prompt {
  font-family: var(--font-mono);
  font-size: 32px;
  font-weight: 700;
  color: var(--accent);
}

.nf-text {
  font-size: 14px;
  line-height: 1.8;
  color: var(--text-2);
  margin-bottom: 26px;
}

.nf-link {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: var(--accent);
}

.nf-link:hover {
  text-decoration: underline;
}
</style>
