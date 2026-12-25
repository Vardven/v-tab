-- baja-tab 数据库结构（Cloudflare D1 / SQLite）
-- 后端首次访问会自动执行同样的建表语句（CREATE TABLE IF NOT EXISTS）并种子示例数据，
-- 本文件仅供手动初始化或排查时参考，可重复执行：
--   npx wrangler d1 execute baja-tab --remote --file schema.sql

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  parent_id INTEGER NOT NULL DEFAULT 0,   -- 0 = 顶层分类
  sort INTEGER NOT NULL DEFAULT 0,        -- 同级内升序
  is_private INTEGER NOT NULL DEFAULT 0   -- 1 = 私密，仅登录可见（含其子分类）
);

CREATE TABLE IF NOT EXISTS bookmarks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL DEFAULT 0, -- 0 = 未分类
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT '',          -- 空 = 前端按域名取 favicon
  sort INTEGER NOT NULL DEFAULT 0,        -- 同分类内升序
  is_private INTEGER NOT NULL DEFAULT 0,  -- 1 = 私密书签，未登录访客不可见
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL                     -- JSON 编码后的设置值
);

CREATE TABLE IF NOT EXISTS pending (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category_id INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_categories_parent ON categories (parent_id, sort, id);
CREATE INDEX IF NOT EXISTS idx_bookmarks_category ON bookmarks (category_id, sort, id);
CREATE INDEX IF NOT EXISTS idx_pending_created ON pending (created_at, id);

CREATE TABLE IF NOT EXISTS submission_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category_id INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,                  -- approved / rejected
  bookmark_id INTEGER,                   -- 通过后生成的书签 id
  submitted_at TEXT,
  reviewed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_submission_history_reviewed ON submission_history (reviewed_at DESC, id DESC);

-- 首次初始化占位表：利用主键唯一约束防止并发 setup 抢注
CREATE TABLE IF NOT EXISTS admin_setup (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  created_at TEXT NOT NULL
);
