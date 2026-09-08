-- CCS 文档库（0009）
-- 树形结构：folder 为目录节点（无正文），文件节点存 Markdown 正文
-- 权限：登录用户可新建（成为创建者）；管理员与创建者可编辑/改名/删除

CREATE TABLE IF NOT EXISTS docs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id  INTEGER,                        -- 所属文件夹 id；NULL = 根目录
  title      TEXT NOT NULL,                  -- 文件名 / 文件夹名
  content    TEXT NOT NULL DEFAULT '',       -- 文件正文（Markdown）；文件夹为空
  is_folder  INTEGER NOT NULL DEFAULT 0,     -- 1 = 文件夹节点
  author_id  INTEGER NOT NULL,               -- 创建者
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (parent_id) REFERENCES docs(id) ON DELETE CASCADE,
  FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_docs_parent ON docs(parent_id, title);
