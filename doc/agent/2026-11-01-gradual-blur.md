# 接入 GradualBlur 页面底部渐隐（2026-11-01）

> 范围：`apps/web/src/components/GradualBlur.vue`（新建）、`apps/web/src/views/HomeView.vue`。
> 组件来源：Vue Bits 的 GradualBlur（TypeScript 版）。

## 本次改动

- 新建 `GradualBlur.vue`，实现堆叠 `backdrop-filter` 层的渐进模糊。
- 在首页 `HomeView.vue` 挂载，固定在视口底部：

```vue
<GradualBlur
  target="page"
  position="bottom"
  height="7rem"
  :strength="2"
  :div-count="6"
  curve="bezier"
  :exponential="true"
  :z-index="40"
/>
```

- `z-index` 显式设为 40：`target="page"` 时组件内部会 +100，实际层级 140，低于搜索弹层（200）和自身导航的下拉菜单（70），避免底边模糊盖住对话框。

## 必要改造

原组件模板依赖 Tailwind 工具类，而本项目没有 Tailwind。直接把类名用的样式补成内联：

- 内层容器：`position: relative; width: 100%; height: 100%`
- 每个模糊层：`position: absolute; inset: 0`
- 外层容器去掉 `relative isolate` 等无效类，位置/尺寸全部由组件自身的 `containerStyle` 控制。

其余逻辑（preset、curve、exponential、responsive、animated、slot）保持原样。

## 验证

- `pnpm --filter @ccs/web typecheck` 通过
- `pnpm --filter @ccs/web build` 通过
- 浏览器 1280×900 截图：视口底部约 7rem 的内容出现渐隐模糊，页面其余部分正常。

## 备注

- 这是 `target="page"` 的固定层，滚动时会一直停留在视口底部，模糊当前位于底边的内容；`pointer-events: none`，不影响交互。
- 如果希望它只出现在页面内容末尾（随文档滚动、不固定），改用 `target="parent"` 并把组件放到一个 `position: relative` 的底部容器里即可。


## 后续调整

用户要求矮一点：底部模糊高度由 `7rem` 改为 `4rem`。


## 后续调整（二）

用户要求与导航栏同高：底部模糊高度由 `4rem` 改为 `48px`（导航 `.navbar-inner` 高度为 48px）。
