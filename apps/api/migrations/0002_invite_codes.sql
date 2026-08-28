-- CCS 邀请码表（0002）
-- 管理员可生成邀请码：可设置使用次数；可选预置账号（用户名/昵称/密码）；
-- 使用次数用完后自动删除；无邀请码的用户走自主申请流程。

CREATE TABLE IF NOT EXISTS invite_codes (
  code                TEXT PRIMARY KEY,
  max_uses            INTEGER NOT NULL DEFAULT 1,
  used_count          INTEGER NOT NULL DEFAULT 0,
  preset_username     TEXT,
  preset_nickname     TEXT,
  preset_password_hash   TEXT,
  preset_password_salt   TEXT,
  created_by          INTEGER NOT NULL,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_invite_codes_created ON invite_codes(created_at);
