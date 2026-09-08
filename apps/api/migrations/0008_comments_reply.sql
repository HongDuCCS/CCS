-- CCS 评论回复（0008）
-- 为 comments 增加 parent_id 自关联：NULL = 顶层评论，非 NULL = 回复
-- ALTER TABLE 非幂等，重复执行报 duplicate column 时视为已应用

ALTER TABLE comments ADD COLUMN parent_id INTEGER;

CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments(parent_id, article_id);
