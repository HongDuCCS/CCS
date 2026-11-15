# 站点图标改为「白框黑底残月 C」（2026-11-16 第二轮）

> 范围：`apps/web/index.html`、`apps/mobile/index.html`、`apps/web/public/`、`apps/mobile/public/`。
> 本文取代同日 [站点图标重设计](2026-11-16-favicon-redesign.md) 的视觉方案（那篇的选型过程与验证方法仍然有效，只是最终图形被本轮要求替换）。

## 结论摘要

按用户要求换成「白框 + 黑底 + 白色圆角 C（形似残月）+ 浅灰阴影 C」的结构：黑色满版底、内缩 2.6 单位的白色细框（1.5 描边）、居中的白色圆头 C（半径 8.6、描边 4.5、开口 110°），右下方偏移 0.9 单位叠一道 `#737373` 的浅灰 C 作阴影，两者合成月相。

不再使用克莱因蓝底与直角几何 C；本轮标识与站点主题色解耦，走黑白 + 月相的高级感路线。

## 具体改动

- `apps/web/public/favicon.svg`：新图形（522 B），`role="img"` + `aria-label="CCS"`。
- 同目录 `favicon.ico`（16/32/48，PNG 负载）、`favicon-32.png`、`apple-touch-icon.png`（180×180）同步重出。
- `apps/mobile/public/` 同一套四件同步替换。
- [`apps/web/index.html:12`](../../apps/web/index.html)、[`apps/mobile/index.html:20`](../../apps/mobile/index.html)：仅更新注释文案，`link` 结构不变。

## 几何参数（改配色/比例时照这个改）

| 元素 | 参数 |
| --- | --- |
| 底 | `rect 32×32 fill #000000` |
| 白框 | `x/y=2.6`、`26.8×26.8`、`stroke #ffffff`、`width 1.5` |
| 白 C | 圆心 (16,16)、`r 8.6`、`stroke 4.5`、`round` 端头、开口 110° |
| 阴影 C | 同路径 `translate(0.9,0.9)`、`stroke #737373`、画在白 C 之前 |
| 端头坐标 | `M20.93 8.96 A8.6 8.6 0 1 0 20.93 23.04` |

阴影用实色 `#737373`（等价于白色 45% 叠在黑底上），避免不同渲染器 alpha 合成差异；描边先画阴影再画白 C，重叠处由白 C 覆盖。

## 选型依据

同尺寸（16/32/64/128px）与 16px 像素放大对比过 9 个方案，主要淘汰原因：

- 阴影用半透明且偏移 1.4 以上 → 小尺寸出现「双 C」重影；
- 补半圈浅灰弧凑整圆 → 16px 读作 `O` / `e`，失去残月感；
- 描边 4.8 + 偏移 0.6 → 16px 糊成实心块；
- 粗白框（1.8、内缩 2.2）→ 白框与 C 边缘黏连，像贴纸。

最终取细框 + 110° 开口 + 0.9 偏移：16px 下白框与 C 之间仍留 1 像素左右的黑色间隙，深色标签栏（`#202124`）上黑底与标签栏同色系，只剩白框与白 C，轮廓依然完整。

## 遗留 / 注意

- 浏览器 favicon 缓存很硬，验证请强制刷新或开无痕窗口。
- 移动端需重新 `pnpm --filter @ccs/mobile build`（或 `cap:sync`）后才生效；本轮未部署。
- 黑底图标在深色标签栏里靠白框界定边界，若以后标签栏改为纯黑（`#000`）会失去外轮廓，届时可把框改为 `#ffffff` 1.5 → 2 或加 1 单位黑边外扩。
- Android 启动图标仍在 `apps/mobile/android/`（未入 Git），未同步。

## 验证

```bash
pnpm --filter @ccs/web build   # 通过（7.06s）
```

- `apps/web/dist/` 内 `favicon.svg`(522B)、`favicon.ico`(2234B)、`favicon-32.png`(715B)、`apple-touch-icon.png`(4172B) 均已生成。
- `apps/web/dist/index.html` 四条图标 `link` 与源文件一致。
- SVG 渲染到 16/32/64/128/180 逐尺寸目视：16px 可辨残月 C、白框闭合；32px 阴影层次可见。
