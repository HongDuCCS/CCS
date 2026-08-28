-- CCS 用户联系方式（0004）
-- 执行一次即可：ALTER TABLE 不支持重复执行（已存在的列会报错）

ALTER TABLE users ADD COLUMN contact TEXT NOT NULL DEFAULT '';
