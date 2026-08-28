-- CCS 消息通知表（0006）
-- 评论等行为通知文章作者；已读消息在每天 0 点后被惰性清理

CREATE TABLE IF NOT EXISTS notifications (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL,          -- 接收者
  type       TEXT NOT NULL DEFAULT 'comment',
  actor_id   INTEGER,                   -- 触发者
  article_id INTEGER,                   -- 相关文章
  content    TEXT NOT NULL DEFAULT '',
  read_at    TEXT,                      -- 已读时间（NULL = 未读）
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read_at, created_at);
