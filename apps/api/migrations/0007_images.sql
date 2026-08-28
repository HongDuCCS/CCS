-- CCS 图片表（0007）：D1 兜底存储
-- 用途：R2 未激活时图片直接存 D1（免费 5GB），上传/读取接口无感切换

CREATE TABLE IF NOT EXISTS images (
  key        TEXT PRIMARY KEY,
  data       BLOB NOT NULL,
  type       TEXT NOT NULL DEFAULT 'image/png',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_images_created ON images(created_at);
