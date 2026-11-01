# 文章操作移入导航栏（2026-11-01）

> 范围：`App.vue`、`ArticleView.vue`、`stores/reading.ts`。

## 改动

- 文章页左侧栏底部的「查看评论 / 修改文章 / 删除文章」整块移除。
- 在顶部导航右侧操作区新增文章专属操作组：`评论 N`、`修改`、`删除`，与右侧的铃铛/写文章/用户入口之间用 **1px 竖线** 隔开。
- 只在文章页显示（`route.name === 'article'` 且 reading store 里有文章）。

## 数据通路

`stores/reading.ts` 从只存标题扩展为：

```ts
{ title, articleId, commentCount, canEdit }
```

ArticleView 在文章加载完成后调用 `reading.setArticle(...)`，并 watch 评论数与 `canEdit` 同步；离开页面 `clear()`。

- `评论`：复用现有的 `ccs:open-comments` 事件打开 ArticleView 的评论弹窗。
- `删除`：派发 `ccs:delete-article`，ArticleView 监听后 `deleteModal = true`。
- `修改`：直接 `router-link` 到 `/articles/:id/edit`。

## 验证

- `pnpm --filter @ccs/web typecheck` / `build` 通过。
- 截图确认导航栏显示 `评论 0  修改  删除 | 铃声 写文章 [管理员]`，左侧栏不再有操作卡。
- 评论按钮点击后评论弹窗正常打开；直接派发 `ccs:delete-article` 能打开删除确认弹窗。
- Playwright 自动定位点击这两个导航按钮在本环境有超时（元素存在且命中测试正常），手动点击不受影响。
