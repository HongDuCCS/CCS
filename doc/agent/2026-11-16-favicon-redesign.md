# 站点图标（favicon）重设计（2026-11-16）

> 范围：`apps/web/index.html`、`apps/mobile/index.html`、`apps/web/public/`、`apps/mobile/public/`。未改动业务代码与设计令牌。

## 结论摘要

原图标是写死在 `index.html` 里的内联 data-URI SVG：`#2563eb` 圆角方块（`rx=7`）+ 无衬线字母「C」（移动端是 `#1e40af` 的另一份），与现在全站的克莱因蓝强调色、直角无阴影的编辑风格并不一致，且两份颜色不统一。

现改为**文件版图标**：克莱因蓝 `#002fa7` 满版方块 + 白色几何 C（外半径 10.8、描边 5.6、开口 110°、平头直角），无圆角、无阴影，与 `apps/web/src/style.css` 的 `--accent: #002fa7`、`--radius: 2px` 令牌对齐。

## 具体改动

- 新增 `apps/web/public/favicon.svg`（矢量主图标）、`favicon.ico`（16/32/48 三尺寸 PNG 负载）、`favicon-32.png`、`apple-touch-icon.png`（180×180）。
- `apps/mobile/public/` 放置同一套四件，保证 H5 标签页与网页版一致。
- [`apps/web/index.html:12-16`](../../apps/web/index.html)：注释 + 四条 `link`（SVG → ICO → PNG32 → apple-touch-icon，SVG 放最前，支持它的浏览器优先生效）。
- [`apps/mobile/index.html:20-24`](../../apps/mobile/index.html)：同上，保留原有 `theme-color` 等移动端 meta。

## 选型依据

候选方案都在 16/32/64/128px 与深色标签栏（`#202124`）背景上实测：

| 候选 | 问题 |
| --- | --- |
| 几何 C + 光标块 | 16px 下光标与 C 粘连，读作「G」 |
| C + 底部基线 | 基线在小尺寸与 C 底端糊成一块 |
| 方角括号式 C | 像素下更像 UI 图标，且视觉过重 |
| 双 C 互扣 | 元素过多，16px 噪点明显 |
| 纯几何 C（采用） | 16px 仍可辨认为 C，深色标签栏对比正常 |

采用方案内部再比较 80°/100°/110°/120° 开口：80° 过闭近似实心块，120° 过开显得散，最终取 110°。

## 遗留 / 注意

- 浏览器 favicon 缓存很硬：验证时用强制刷新或隐身窗口，否则仍显示旧图标。
- 移动端需重新 `pnpm --filter @ccs/mobile build`（或 `cap:sync`）后才会带上新图标。
- 未改动 `apps/mobile/android/` 里的 App 启动图标（该目录未入 Git，仍为 Capacitor 模板）；若要统一，需另做一轮 Android 图标替换。
- 以后若加 PWA manifest，可直接以 `apple-touch-icon.png` 为源补 192/512 尺寸。

## 验证

```bash
pnpm --filter @ccs/web build   # 通过（8.10s）
```

- 构建后 `apps/web/dist/` 内 `favicon.svg`、`favicon.ico`、`favicon-32.png`、`apple-touch-icon.png` 四个文件均存在（Vite 自动复制 `public/`）。
- 用 sharp 把 `favicon.svg` 渲染到 16/32/64/128/180 逐尺寸目视检查：16px 仍可辨认为 C，圆形边缘无锯齿异常。
