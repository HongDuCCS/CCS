# 首页第五步：净化与统一质感（2026-11-01）

> 范围：`apps/web/src/style.css`、`apps/web/src/App.vue`、`apps/web/src/views/HomeView.vue`。
> 目标：在第三步的网格骨架上继续降噪——背景不抢字、缩略图统一灰度、蓝色只做点缀。

## Hero（重点）

- 底图：`.hero-cover` 加 `filter: grayscale(100%) blur(8px) brightness(0.4)`，并用 `transform: scale(1.08)` 过扫，避免模糊后边缘露白。代码截图彻底退化成暗色纹理。
- 遮罩：由均匀 `rgba(0,0,0,.78)` 换成 `linear-gradient(to top, rgba(0,0,0,.95) 0%, rgba(0,0,0,.6) 100%)`。
- 文字：`/// HEADLINE` 左上；主标题左下 `#E2E8F0`、48px、900 字重、`line-height: 1`；摘要与作者/时间紧贴标题下方，使用 `rgba(226,232,240,.72 / .55)`。无任何边框。
- 分类小字仍用 `--accent-bright`，在深色渐变上保持可读。

## 右侧列表

- 缩略图强制黑白：`filter: grayscale(100%) contrast(1.1)`，并且**移除了所有 hover 恢复彩色的规则**。
- 文章标题默认 `var(--article-title)`（亮 `#000` / 暗 `#fff`），只有 `.secondary-item:hover` 时才变强调色。
- 分类标签缩到 `10px`，仍是克莱因蓝。
- 条目之间保留 1px `var(--border)` 分隔线。

## 导航与暗色

- 亮色背景 `--bg` 改为 `#F9F9F9`；暗色保持 `#0A0F1D`。
- 当前导航项下划线从 2px 蓝色改为 **1px `var(--text)`**（亮色近黑、暗色近白）。
- `[管理员]` 与昵称字重从 700 改为 400。
- 大标题（Hero / 区块标题）在暗色下使用 `#E2E8F0`；右侧文章标题按要求用纯白 `#fff`。为此新增 `--article-title` 令牌。

## 分类区

- `mini-cover` 同样常驻 `grayscale(100%) contrast(1.1)`。
- 所有图片继续 `width/height: 100%` + `object-fit: cover`，统一裁剪不变形。

## 验证

```bash
pnpm --filter @ccs/web typecheck   # 通过
```

浏览器 1280×1000 截图：亮色首页、暗色首页、暗色下滚后的分类区。大图已成为暗色纹理，右侧标题为黑/白默认色，所有缩略图灰度统一，`>` 标题与 1px 导航线正常。

## 备注

- Hero 的滤镜在用户给定的 `blur(8px) brightness(0.4)` 基础上补了 `grayscale(100%)`，目的是让彩色代码截图也统一成冷色质感；如果希望保留极弱的颜色，只需去掉这一项。
- 暗色强调色仍是同色相提亮的 `#4C6FFF`（非 `#002FA7`），原因见第四步记录：深藏青底上直接用克莱因蓝小字会失去对比度。


## 后续调整（同日）

用户要求把「悬停恢复彩色」加回来：

- 右侧列表、分类区、最近文档的缩略图重新加上 `transition: filter 0.2s`，悬停对应卡片时 `filter: grayscale(0%) contrast(1)`。
- Hero 也恢复彩色，但**保留模糊与压暗**：悬停时 `filter: grayscale(0%) blur(8px) brightness(0.4)`，避免背景重新变成杂乱的代码截图。

已在浏览器中实测：鼠标停在分类区第一张图上时，该图恢复彩色、标题变蓝，其余图片保持灰度。


## 再调整（同日）

用户要求大图「悬停恢复」到原始状态，因此 Hero 的悬停规则改为完全移除滤镜：

```css
.hero-card:hover .hero-cover {
  filter: none;
}
```

- 默认：`grayscale(100%) blur(8px) brightness(0.4)`（模糊 + 压暗 + 灰度）。
- 悬停：去模糊、去压暗、恢复彩色。
- 渐变遮罩 `linear-gradient(...)` 保持不变，继续保证左下标题的可读性。

已在浏览器中确认悬停时 `getComputedStyle(img).filter === "none"`。


## 再调整（同日·二）

用户要求保留渐变遮罩、去掉图片的深色滤镜：

- `.hero-cover` 的默认滤镜从 `grayscale(100%) blur(8px) brightness(0.4)` 改为 `grayscale(100%) blur(8px)`，不再由图片自身压暗。
- 暗色完全交给保留的 `.hero-shade` 渐变遮罩。
- 悬停仍为 `filter: none`。


## 再调整（同日·三）

用户要求去掉模糊：

- `.hero-cover` 默认滤镜改为纯 `grayscale(100%)`，同时移除为模糊过扫而加的 `transform: scale(1.08)`。
- 暗色仍由 `.hero-shade` 渐变遮罩负责；悬停 `filter: none`。


## 再调整（同日·四）

用户要求首页预览图改回圆角：

- `.hero-card`：`border-radius: 16px`
- `.secondary-cover`：`border-radius: 10px`
- `.mini-cover-wrap`（分类区 16:9 封面）：`border-radius: 10px`
- `.recent-doc-cover`：`border-radius: 10px`

仅首页预览图，其余页面与容器保持直角。已在 1280×900 截图确认 Hero 与右栏缩略图圆角生效。


## 再调整（同日·五）

用户要求取消「灰度 + 悬停恢复彩色」，所有图片默认彩色：

- 首页：Hero、次头条、分类区、最近文档
- 分类页：Lead、文章流
- 文档中心：列表封面、文档头封面
- 个人主页：文章列表封面
- 文章详情：文章概括封面

已移除全部 `filter: grayscale(...)` 与对应的 `:hover { filter: ... }` 规则；图片保持原色。
