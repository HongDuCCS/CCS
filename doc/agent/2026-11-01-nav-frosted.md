# 导航栏毛玻璃（2026-11-01）

> 范围：`apps/web/src/style.css`、`apps/web/src/App.vue`。

## 改动

- 新增 `--nav-bg` 令牌：
  - 亮色 `rgba(249, 249, 249, 0.72)`
  - 暗色 `rgba(10, 15, 29, 0.72)`
- `.navbar` 背景从纯色 `var(--bg)` 改为 `var(--nav-bg)`，并加：

```css
-webkit-backdrop-filter: blur(14px) saturate(150%);
backdrop-filter: blur(14px) saturate(150%);
```

- 底部 1px `--rule-strong` 边线保留，保证吸顶时有明确边界。
- 同时把首页底部 `GradualBlur` 的高度设为 `48px`，与导航栏内容区高度对齐。

## 验证

- 浏览器读取计算样式：`navBg = rgba(249, 249, 249, 0.72)`、`navBackdrop = blur(14px) saturate(1.5)`、`navHeight ≈ 48.8px`、`blurHeight = 48px`。
- 滚动到图片区域后截图：导航栏后方能看到被模糊的图片底色，毛玻璃生效。
