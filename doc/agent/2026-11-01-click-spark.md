# 接入 ClickSpark 点击火花（2026-11-01）

> 范围：`apps/web/src/components/ClickSpark.vue`（新建）、`apps/web/src/views/ArticleView.vue`。

## 组件改造

Vue Bits 的 ClickSpark 依赖 Tailwind 的 `relative / w-full / absolute inset-0`，项目没有 Tailwind，改为内联样式：

- 容器 `position: relative; width/height: 100%`
- canvas `position: absolute; inset: 0; width/height: 100%; pointer-events: none`

另外做了两点优化：

- rAF 只在有火花时运行，火花消失后停止，不会常驻清屏。
- `sparkColor` 支持传 `var(--accent)`，绘制时用 `getComputedStyle` 解析，自动跟随亮/暗主题。

## 挂载位置

已改为全站：`App.vue` 的 `<main class="site-main">` 内包住 `<router-view>`，所有路由页面点击都会触发；文章页原先的局部 `ClickSpark` 包裹已移除，避免双重火花。

```vue
<ClickSpark
  spark-color="var(--accent)"
  :spark-size="9"
  :spark-radius="20"
  :spark-count="10"
  :duration="450"
>
```

点击文章区域任意位置会出现 10 条同心放射线，颜色取当前主题的强调色。

## 验证

- `pnpm --filter @ccs/web typecheck` / `build` 通过。
- 用真实坐标点击正文（700,500）后，canvas `stroke()` 被调用 420 次（10 条 × 多帧），火花正常绘制。
- 通过 `dispatchEvent` 合成的 click 不会触发 Vue 的 `@click`（浏览器事件派发差异），真实点击正常；截图因为耗时超过 450ms 动画时长，没有留下火花轨迹。

## 备注

现在全站生效，包括后台与编辑器；如果觉得工具页太吵，可以只在展示页包一层。


## 更新（全站）

- 挂载点移到 `App.vue` 的 `<main>`。
- 真实点击验证：`sparks.length === 10`，绘制正常。
