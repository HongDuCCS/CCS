-- CCS 文档增强（0010）
-- 1. docs 增加封面与概括字段
-- 2. 文档评论表（独立于文章评论，支持回复链）
-- 3. notifications 增加 doc_id 以支持文档评论通知

ALTER TABLE docs ADD COLUMN cover TEXT NOT NULL DEFAULT '';
ALTER TABLE docs ADD COLUMN summary TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS doc_comments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id     INTEGER NOT NULL,
  parent_id  INTEGER,
  user_id    INTEGER NOT NULL,
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (doc_id) REFERENCES docs(id) ON DELETE CASCADE,
  FOREIGN KEY (parent_id) REFERENCES doc_comments(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_doc_comments_doc ON doc_comments(doc_id, created_at);
CREATE INDEX IF NOT EXISTS idx_doc_comments_parent ON doc_comments(parent_id);

ALTER TABLE notifications ADD COLUMN doc_id INTEGER;
