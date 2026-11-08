-- CCS 在线状态（0011）
-- presence_users：用户级在线锚点，记录本次上线的 online_since（用于稳定排序）
-- presence_tabs：每个浏览器标签页的心跳，用于判断是否还有任意标签页在线
-- 说明：关闭标签页时删除对应 tab 行；用户是否在线以“是否还有活跃 tab”为准。
--       全部 tab 关闭后，锚点保留一小段时间（刷新页面不改变排序），之后由心跳/定时任务清理。

CREATE TABLE IF NOT EXISTS presence_users (
  user_id      INTEGER PRIMARY KEY,
  online_since INTEGER NOT NULL,
  last_seen    INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS presence_tabs (
  user_id   INTEGER NOT NULL,
  tab_id    TEXT NOT NULL,
  last_seen INTEGER NOT NULL,
  PRIMARY KEY (user_id, tab_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_presence_users_since ON presence_users(online_since);
CREATE INDEX IF NOT EXISTS idx_presence_users_seen ON presence_users(last_seen);
CREATE INDEX IF NOT EXISTS idx_presence_tabs_seen ON presence_tabs(last_seen);
