-- CCS 用户头像与签名（0003）
-- 执行一次即可：ALTER TABLE 不支持重复执行（已存在的列会报错）

ALTER TABLE users ADD COLUMN avatar TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN signature TEXT NOT NULL DEFAULT '';
