// baja-tab 后端：Cloudflare Pages Functions 单入口，路由全部 /api/*。
// 绑定：D1 = DB，KV = KV。全部原创实现，无第三方依赖。
//
// 鉴权：
//   - 管理员密码存 KV（键 admin_password，盐 + SHA-256 哈希），首次访问经 /api/setup 设置；
//   - 登录后发 HttpOnly session cookie，session 本体存 KV（键 session:<id>，7 天过期）；
//   - 也可带 Authorization: Bearer <api_token>（api_token 是 settings 里的设置值，非空时生效），
//     供浏览器扩展等跨域客户端调用，故全部响应带 CORS 头。
//
// 数据：首次访问自动建表（CREATE TABLE IF NOT EXISTS），表为空且从未种子过时写入示例分类/书签。

const SESSION_COOKIE = 'baja_session';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 天
const PASSWORD_KV_KEY = 'admin_password';
const SEEDED_MARKER_KEY = '__seeded'; // settings 内部标记，防止删空分类后重新种子
const MAX_BODY_BYTES = 10 * 1024 * 1024;

// 与前端 shared.js 的 DEFAULT_SETTINGS 保持一致（契约约定）；后端以此为默认值合并已存设置。
const DEFAULT_SETTINGS = {
  site_name: 'V Tab（微书签管理）',
  site_description: '',
  logo_url: '',
  github_url: 'https://github.com/Vardven/v-tab',
  show_clock: true,
  clock_size: 64,
  clock_color: '',
  clock_opacity: 100,
  clock_shadow: true,
  clock_bold: true,
  hitokoto_custom: '',
  hide_hitokoto: false, hitokoto_brackets: true,
  screensaver_shadow: true,
  screensaver_bold: true,
  show_category_count: true,
  category_position: 'below_search', // top / above_search / below_search / left
  category_flow: 'single', // single / multi
  remember_category: false,
  search_enabled: true,
  card_style: 'style2', // style1 / style2 / style3
  grid_cols: 5,
  mobile_grid_cols: 2,
  card_animation: 'slideUp', // radial / slideUp / fadeIn / slideLeft / slideRight / converge / flip / random
  respect_reduced_motion: false,
  wallpaper: '',
  wallpaper_mobile: '',
  blur: 0,
  blur_mobile: '', // 空表示跟随 blur
  dark_mode: 'auto', // auto / light / dark
  title_size: 28,
  hitokoto_size: 16, hitokoto_color: '', hitokoto_font: '', clock_font: '', clock_jump: true, clock_size_minimal: 0, clock_seconds: true, clock_show_date: true, clock_lunar: true, clock_weekday: true, 
  card_title_size: 15,
  card_desc_size: 13,
  allow_submit: false,
  api_token: '',
  mobile_overrides: '',
  global_font: 'zenmaru',
};

// ---------------------------------------------------------------------------
// 通用工具
// ---------------------------------------------------------------------------

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
};

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function fail(status, message, extra = {}) {
  return json({ error: message, ...extra }, status);
}

async function readBody(request) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length > MAX_BODY_BYTES) {
    throw Object.assign(new Error('请求体过大'), { status: 413 });
  }
  const text = await request.text();
  if (!text.trim()) return {};
  try {
    const parsed = JSON.parse(text);
    if (parsed === null || typeof parsed !== 'object') {
      throw Object.assign(new Error('请求体必须是 JSON 对象'), { status: 400 });
    }
    return parsed;
  } catch (err) {
    if (err.status) throw err;
    throw Object.assign(new Error('请求体不是合法 JSON'), { status: 400 });
  }
}

function cleanString(value, maxLength = 2000) {
  if (value === null || value === undefined) return '';
  return String(value).trim().slice(0, maxLength);
}

function toInt(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function toBoolInt(value) {
  return value === true || value === 1 || value === '1' || value === 'true' ? 1 : 0;
}

// 规范化用户填的网址：无协议时补 https://，只允许 http/https，挡掉 javascript: 等。
function normalizeUrl(raw) {
  let value = cleanString(raw, 4000);
  if (!value) return '';
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) value = `https://${value}`;
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return '';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
  if (!parsed.hostname) return '';
  return parsed.toString();
}

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

function toHex(bytes) {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function toBase64Url(bytes) {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return toHex(new Uint8Array(digest));
}

// 常量时间比较，避免逐字符短路泄露。
function timingSafeEqual(a, b) {
  const left = new TextEncoder().encode(String(a));
  const right = new TextEncoder().encode(String(b));
  let diff = left.length ^ right.length;
  const len = Math.max(left.length, right.length);
  for (let i = 0; i < len; i += 1) {
    diff |= (left[i] || 0) ^ (right[i] || 0);
  }
  return diff === 0;
}

function parseCookies(request) {
  const header = request.headers.get('cookie') || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const rawValue = part.slice(eq + 1).trim();
    let value = rawValue;
    try {
      value = decodeURIComponent(rawValue);
    } catch {
      // 非法百分号编码时保留原值，避免整站接口 500
    }
    cookies[part.slice(0, eq).trim()] = value;
  }
  return cookies;
}

function sessionCookie(request, sessionId, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${encodeURIComponent(sessionId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

// ---------------------------------------------------------------------------
// 数据库初始化与种子
// ---------------------------------------------------------------------------

const TABLE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS categories (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     name TEXT NOT NULL,
     parent_id INTEGER NOT NULL DEFAULT 0,
     sort INTEGER NOT NULL DEFAULT 0,
     is_private INTEGER NOT NULL DEFAULT 0
   )`,
  `CREATE TABLE IF NOT EXISTS bookmarks (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     category_id INTEGER NOT NULL DEFAULT 0,
     title TEXT NOT NULL,
     url TEXT NOT NULL,
     description TEXT NOT NULL DEFAULT '',
     icon TEXT NOT NULL DEFAULT '',
     sort INTEGER NOT NULL DEFAULT 0,
     is_private INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  `CREATE TABLE IF NOT EXISTS settings (
     key TEXT PRIMARY KEY,
     value TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS pending (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     title TEXT NOT NULL,
     url TEXT NOT NULL,
     description TEXT NOT NULL DEFAULT '',
     category_id INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  'CREATE INDEX IF NOT EXISTS idx_categories_parent ON categories (parent_id, sort, id)',
  'CREATE INDEX IF NOT EXISTS idx_bookmarks_category ON bookmarks (category_id, sort, id)',
  'CREATE INDEX IF NOT EXISTS idx_pending_created ON pending (created_at, id)',
  `CREATE TABLE IF NOT EXISTS submission_history (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     title TEXT NOT NULL,
     url TEXT NOT NULL,
     description TEXT NOT NULL DEFAULT '',
     category_id INTEGER NOT NULL DEFAULT 0,
     status TEXT NOT NULL,
     bookmark_id INTEGER,
     submitted_at TEXT,
     reviewed_at TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  'CREATE INDEX IF NOT EXISTS idx_submission_history_reviewed ON submission_history (reviewed_at DESC, id DESC)',
  `CREATE TABLE IF NOT EXISTS admin_setup (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     created_at TEXT NOT NULL
   )`,
];

const SEED_CATEGORIES = [
  { id: 1, name: '常用', parent_id: 0, sort: 1, is_private: 0 },
  { id: 2, name: '开发', parent_id: 0, sort: 2, is_private: 0 },
  { id: 3, name: '资讯', parent_id: 0, sort: 3, is_private: 0 },
];

const SEED_BOOKMARKS = [
  { id: 1, category_id: 1, title: 'GitHub', url: 'https://github.com/', description: '代码托管与协作', sort: 1 },
  { id: 2, category_id: 1, title: 'Cloudflare', url: 'https://dash.cloudflare.com/', description: 'Cloudflare 控制台', sort: 2 },
  { id: 3, category_id: 1, title: 'Google', url: 'https://www.google.com/', description: '搜索引擎', sort: 3 },
  { id: 4, category_id: 2, title: 'MDN Web Docs', url: 'https://developer.mozilla.org/', description: 'Web 开发文档', sort: 1 },
  { id: 5, category_id: 2, title: 'Cloudflare Docs', url: 'https://developers.cloudflare.com/', description: 'Cloudflare 开发者文档', sort: 2 },
  { id: 6, category_id: 3, title: 'Hacker News', url: 'https://news.ycombinator.com/', description: '科技资讯', sort: 1 },
];

let initPromise = null;

function ensureDb(env) {
  if (!initPromise) {
    initPromise = initDb(env).catch((err) => {
      initPromise = null; // 失败后允许下个请求重试
      throw err;
    });
  }
  return initPromise;
}

async function initDb(env) {
  await env.DB.batch(TABLE_STATEMENTS.map((sql) => env.DB.prepare(sql)));
  // 老库迁移：书签私密字段
  try {
    await env.DB.prepare('ALTER TABLE bookmarks ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0').run();
  } catch (e) { /* 列已存在 */ }

  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM categories').first();
  if (row && row.n > 0) {
    // 已有数据（例如手动导入过）：记下标记，之后即使删空也不再种子。
    await env.DB.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)')
      .bind(SEEDED_MARKER_KEY, '"1"')
      .run();
    return;
  }

  // 先抢标记再种子：标记已存在说明种子过（用户后来删空了分类），不再重复写入。
  const marker = await env.DB.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)')
    .bind(SEEDED_MARKER_KEY, '"1"')
    .run();
  if (!marker.meta || marker.meta.changes === 0) return;

  const now = new Date().toISOString();
  const statements = [
    ...SEED_CATEGORIES.map((c) =>
      env.DB.prepare('INSERT INTO categories (id, name, parent_id, sort, is_private) VALUES (?, ?, ?, ?, ?)')
        .bind(c.id, c.name, c.parent_id, c.sort, c.is_private)),
    ...SEED_BOOKMARKS.map((b) =>
      env.DB.prepare(
        'INSERT INTO bookmarks (id, category_id, title, url, description, icon, sort, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(b.id, b.category_id, b.title, b.url, b.description, '', b.sort, now)),
  ];
  await env.DB.batch(statements);
}

// ---------------------------------------------------------------------------
// 设置
// ---------------------------------------------------------------------------

function coerceSetting(key, value) {
  const fallback = DEFAULT_SETTINGS[key];
  if (typeof fallback === 'boolean') {
    return value === true || value === 1 || value === '1' || value === 'true';
  }
  if (typeof fallback === 'number') {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }
  // blur_mobile 默认 '' 但也可为数字，统一按字符串存，前端自行解析。
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

async function getSettings(env) {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  const settings = { ...DEFAULT_SETTINGS };
  for (const row of results || []) {
    if (!(row.key in DEFAULT_SETTINGS)) continue; // 忽略内部标记与未知键
    let value = row.value;
    try {
      value = JSON.parse(row.value);
    } catch {
      // 旧数据可能是未 JSON 编码的裸字符串，直接用。
    }
    settings[row.key] = coerceSetting(row.key, value);
  }
  if (settings.site_name === 'Baja Tab') settings.site_name = 'V Tab';
  if (settings.github_url === 'https://github.com/Vardven/baja-tab') settings.github_url = 'https://github.com/Vardven/v-tab';
  return settings;
}

function settingsUpsertStatements(env, entries) {
  return entries.map(([key, value]) =>
    env.DB.prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    ).bind(key, JSON.stringify(value)));
}

// 只接受契约内的设置键，忽略未知键与内部键；返回实际写入的 [key, value] 列表。
function pickSettings(input) {
  const entries = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) return entries;
  for (const [key, value] of Object.entries(input)) {
    if (!(key in DEFAULT_SETTINGS)) continue;
    entries.push([key, coerceSetting(key, value)]);
  }
  return entries;
}

// ---------------------------------------------------------------------------
// 鉴权
// ---------------------------------------------------------------------------

async function getPasswordRecord(env) {
  const raw = await env.KV.get(PASSWORD_KV_KEY);
  if (!raw) return null;
  try {
    const record = JSON.parse(raw);
    if (record && record.salt && record.hash) return record;
  } catch {
    // 损坏的记录按未设置处理，可重新 setup 覆盖。
  }
  return null;
}

const PBKDF2_ITERATIONS = 100000;

async function pbkdf2Hex(salt, password, iterations) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return toHex(new Uint8Array(bits));
}

// 兼容旧记录：algo 为 PBKDF2-SHA256 走多轮派生，否则沿用旧的单轮 SHA-256。
async function hashPassword(salt, password, record) {
  if (record && record.algo === 'PBKDF2-SHA256') {
    return pbkdf2Hex(salt, password, record.iterations || PBKDF2_ITERATIONS);
  }
  return sha256Hex(`${salt}:${password}`);
}

async function createSession(env) {
  const sessionId = toBase64Url(randomBytes(32));
  const now = Date.now();
  await env.KV.put(
    `session:${sessionId}`,
    JSON.stringify({ created_at: now, expires_at: now + SESSION_TTL_SECONDS * 1000 }),
    { expirationTtl: SESSION_TTL_SECONDS },
  );
  return sessionId;
}

// 返回 { authed, needsSetup, via }。settings 传入以复用已读的 api_token。
async function getAuthState(request, env, settings) {
  const [passwordRecord, sessionId] = [await getPasswordRecord(env), parseCookies(request)[SESSION_COOKIE]];
  const needsSetup = !passwordRecord;

  if (sessionId) {
    const raw = await env.KV.get(`session:${sessionId}`);
    if (raw) {
      let valid = true;
      try {
        const session = JSON.parse(raw);
        if (session.expires_at && session.expires_at < Date.now()) valid = false;
      } catch {
        valid = false;
      }
      if (valid) return { authed: true, needsSetup, via: 'session' };
      await env.KV.delete(`session:${sessionId}`);
    }
  }

  const authHeader = request.headers.get('authorization') || '';
  const bearer = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = settings && typeof settings.api_token === 'string' ? settings.api_token : '';
  if (bearer && token && timingSafeEqual(bearer[1].trim(), token)) {
    return { authed: true, needsSetup, via: 'token' };
  }

  return { authed: false, needsSetup, via: null };
}

// ---------------------------------------------------------------------------
// 分类 / 书签读取与可见性
// ---------------------------------------------------------------------------

async function getCategories(env) {
  const { results } = await env.DB.prepare(
    'SELECT id, name, parent_id, sort, is_private FROM categories ORDER BY sort ASC, id ASC',
  ).all();
  return (results || []).map((c) => ({
    id: c.id,
    name: c.name,
    parent_id: c.parent_id,
    sort: c.sort,
    is_private: c.is_private ? 1 : 0,
  }));
}

async function getBookmarks(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, category_id, title, url, description, icon, sort, is_private, created_at
     FROM bookmarks ORDER BY sort ASC, id ASC`,
  ).all();
  return results || [];
}

// 私密分类及其全部后代都不可见（子分类即使标公开，挂在私密父级下也一并隐藏）。
function privateCategoryIds(categories) {
  const childrenOf = new Map();
  for (const c of categories) {
    if (!childrenOf.has(c.parent_id)) childrenOf.set(c.parent_id, []);
    childrenOf.get(c.parent_id).push(c.id);
  }
  const hidden = new Set();
  const queue = categories.filter((c) => c.is_private).map((c) => c.id);
  while (queue.length) {
    const id = queue.pop();
    if (hidden.has(id)) continue;
    hidden.add(id);
    queue.push(...(childrenOf.get(id) || []));
  }
  return hidden;
}

function descendantIds(categories, rootId) {
  const childrenOf = new Map();
  for (const c of categories) {
    if (!childrenOf.has(c.parent_id)) childrenOf.set(c.parent_id, []);
    childrenOf.get(c.parent_id).push(c.id);
  }
  const found = new Set([rootId]);
  const queue = [rootId];
  while (queue.length) {
    const id = queue.pop();
    for (const child of childrenOf.get(id) || []) {
      if (!found.has(child)) {
        found.add(child);
        queue.push(child);
      }
    }
  }
  return [...found];
}

// parentId 是否会形成环（沿父链上溯会回到 selfId）。
function createsCycle(categories, selfId, parentId) {
  const parentOf = new Map(categories.map((c) => [c.id, c.parent_id]));
  let current = parentId;
  const seen = new Set();
  while (current && current !== 0) {
    if (current === selfId) return true;
    if (seen.has(current)) return true;
    seen.add(current);
    current = parentOf.get(current) || 0;
  }
  return false;
}

async function nextSort(env, table, column, ownerId) {
  const row = await env.DB.prepare(
    `SELECT COALESCE(MAX(sort), 0) + 1 AS next FROM ${table} WHERE ${column} = ?`,
  ).bind(ownerId).first();
  return row ? row.next : 1;
}

// ---------------------------------------------------------------------------
// 各接口处理
// ---------------------------------------------------------------------------

async function handlePublic(request, env) {
  const settings = await getSettings(env);
  const auth = await getAuthState(request, env, settings);
  const [categories, bookmarks] = [await getCategories(env), await getBookmarks(env)];

  const hidden = auth.authed ? new Set() : privateCategoryIds(categories);
  const visibleCategories = categories.filter((c) => !hidden.has(c.id));
  const visibleBookmarks = bookmarks.filter((b) => !hidden.has(b.category_id) && (auth.authed || !b.is_private));

  const counts = new Map();
  for (const b of visibleBookmarks) counts.set(b.category_id, (counts.get(b.category_id) || 0) + 1);

  // 未登录时绝不下发 api_token 本身，只给空串占位保持字段齐全。
  const publicSettings = { ...settings, api_token: auth.authed ? settings.api_token : '' };

  return json({
    ok: true,
    settings: publicSettings,
    categories: visibleCategories.map((c) => ({ ...c, count: counts.get(c.id) || 0 })),
    bookmarks: visibleBookmarks.map((b) => ({
      id: b.id,
      category_id: b.category_id,
      title: b.title,
      url: b.url,
      description: b.description,
      icon: b.icon,
      sort: b.sort,
      is_private: b.is_private ? 1 : 0,
    })),
    authed: auth.authed,
    needsSetup: auth.needsSetup,
  });
}

async function handleSetup(request, env) {
  const body = await readBody(request);
  const password = typeof body.password === 'string' ? body.password : '';
  if (password.length < 6) return fail(400, '密码至少需要 6 位');

  if (await getPasswordRecord(env)) {
    return fail(409, '管理员密码已设置，不能重复初始化', { needsSetup: false });
  }

  // 用 D1 主键唯一约束抢占初始化资格，避免并发 setup 互相覆盖。
  const claim = await env.DB.prepare(
    'INSERT OR IGNORE INTO admin_setup (id, created_at) VALUES (1, ?)',
  ).bind(new Date().toISOString()).run();
  if (!claim.meta || claim.meta.changes !== 1) {
    return fail(409, '管理员密码已设置或正在初始化', { needsSetup: false });
  }

  const salt = toHex(randomBytes(16));
  const iterations = PBKDF2_ITERATIONS;
  const record = {
    algo: 'PBKDF2-SHA256',
    iterations,
    salt,
    hash: await hashPassword(salt, password, { algo: 'PBKDF2-SHA256', iterations }),
    created_at: new Date().toISOString(),
  };
  try {
    await env.KV.put(PASSWORD_KV_KEY, JSON.stringify(record));
  } catch (e) {
    // 写密码失败则释放初始化标记，允许重试
    await env.DB.prepare('DELETE FROM admin_setup WHERE id = 1').run().catch(() => {});
    throw e;
  }

  const sessionId = await createSession(env);
  return json(
    { ok: true, authed: true, needsSetup: false },
    200,
    { 'Set-Cookie': sessionCookie(request, sessionId, SESSION_TTL_SECONDS) },
  );
}

async function handleLogin(request, env) {
  const body = await readBody(request);
  const password = typeof body.password === 'string' ? body.password : '';
  const record = await getPasswordRecord(env);
  if (!record) return fail(409, '管理员密码尚未设置，请先完成首次设置', { needsSetup: true });
  if (!password) return fail(400, '请输入密码');

  // 简单的登录失败限流：同一 IP 15 分钟内最多失败 10 次
  const ip = (request.headers.get('cf-connecting-ip')
    || (request.headers.get('x-forwarded-for') || '').split(',')[0]
    || 'unknown').trim();
  const failKey = `login_fail:${ip}`;
  const failCount = Number(await env.KV.get(failKey)) || 0;
  if (failCount >= 10) return fail(429, '尝试次数过多，请 15 分钟后再试');

  const hash = await hashPassword(record.salt, password, record);
  if (!timingSafeEqual(hash, record.hash)) {
    await env.KV.put(failKey, String(failCount + 1), { expirationTtl: 900 });
    return fail(401, '密码不正确');
  }
  await env.KV.delete(failKey);

  // 旧记录登录成功后升级为 PBKDF2
  if (record.algo !== 'PBKDF2-SHA256') {
    const salt = toHex(randomBytes(16));
    const iterations = PBKDF2_ITERATIONS;
    const upgraded = {
      algo: 'PBKDF2-SHA256',
      iterations,
      salt,
      hash: await hashPassword(salt, password, { algo: 'PBKDF2-SHA256', iterations }),
      created_at: record.created_at || new Date().toISOString(),
    };
    await env.KV.put(PASSWORD_KV_KEY, JSON.stringify(upgraded));
  }

  const sessionId = await createSession(env);
  return json(
    { ok: true, authed: true, needsSetup: false },
    200,
    { 'Set-Cookie': sessionCookie(request, sessionId, SESSION_TTL_SECONDS) },
  );
}

async function handleLogout(request, env) {
  const sessionId = parseCookies(request)[SESSION_COOKIE];
  if (sessionId) await env.KV.delete(`session:${sessionId}`);
  return json(
    { ok: true, authed: false },
    200,
    { 'Set-Cookie': sessionCookie(request, '', 0) },
  );
}

// --- 分类 CRUD -------------------------------------------------------------

async function validateCategoryInput(env, input, existing) {
  const name = input.name !== undefined ? cleanString(input.name, 100) : existing?.name || '';
  if (!name) return { error: '分类名称不能为空' };

  const parentId = input.parent_id !== undefined ? toInt(input.parent_id, 0) : existing?.parent_id || 0;
  if (parentId < 0) return { error: 'parent_id 不合法' };

  const categories = await getCategories(env);
  if (parentId !== 0 && !categories.some((c) => c.id === parentId)) {
    return { error: '父分类不存在' };
  }
  if (existing && createsCycle(categories, existing.id, parentId)) {
    return { error: '父分类不能是自己或自己的子分类' };
  }

  const isPrivate = input.is_private !== undefined
    ? toBoolInt(input.is_private)
    : existing?.is_private || 0;
  let sort = input.sort !== undefined ? toInt(input.sort, 0) : existing?.sort;
  if (sort === undefined) sort = await nextSort(env, 'categories', 'parent_id', parentId);

  return { value: { name, parent_id: parentId, is_private: isPrivate, sort } };
}

async function handleCreateCategory(request, env) {
  const body = await readBody(request);
  const { value, error } = await validateCategoryInput(env, body, null);
  if (error) return fail(400, error);
  const result = await env.DB.prepare(
    'INSERT INTO categories (name, parent_id, sort, is_private) VALUES (?, ?, ?, ?)',
  ).bind(value.name, value.parent_id, value.sort, value.is_private).run();
  const category = { id: result.meta.last_row_id, ...value };
  return json({ ok: true, ...category, category }, 201);
}

async function handleUpdateCategory(request, env, id) {
  const body = await readBody(request);
  const targetId = id || toInt(body.id, 0);
  if (!targetId) return fail(400, '缺少分类 id');
  const existing = (await getCategories(env)).find((c) => c.id === targetId);
  if (!existing) return fail(404, '分类不存在');
  const { value, error } = await validateCategoryInput(env, body, existing);
  if (error) return fail(400, error);
  await env.DB.prepare(
    'UPDATE categories SET name = ?, parent_id = ?, sort = ?, is_private = ? WHERE id = ?',
  ).bind(value.name, value.parent_id, value.sort, value.is_private, targetId).run();
  const category = { id: targetId, ...value };
  return json({ ok: true, ...category, category });
}

async function handleDeleteCategory(request, env, id) {
  let targetId = id;
  if (!targetId) {
    const url = new URL(request.url);
    targetId = toInt(url.searchParams.get('id'), 0);
  }
  if (!targetId) {
    const body = await readBody(request).catch(() => ({}));
    targetId = toInt(body.id, 0);
  }
  if (!targetId) return fail(400, '缺少分类 id');

  const categories = await getCategories(env);
  if (!categories.some((c) => c.id === targetId)) return fail(404, '分类不存在');

  // 级联删除：该分类、其全部子分类，以及这些分类下的书签一并删除。
  const ids = descendantIds(categories, targetId);
  const placeholders = ids.map(() => '?').join(', ');
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM bookmarks WHERE category_id IN (${placeholders})`).bind(...ids),
    env.DB.prepare(`DELETE FROM categories WHERE id IN (${placeholders})`).bind(...ids),
  ]);
  return json({ ok: true, deleted_categories: ids.length });
}

// --- 书签 CRUD -------------------------------------------------------------

async function validateBookmarkInput(env, input, existing) {
  const title = input.title !== undefined
    ? cleanString(input.title, 300)
    : existing?.title || '';
  if (!title) return { error: '书签标题不能为空' };

  const rawUrl = input.url !== undefined ? input.url : existing?.url || '';
  const url = normalizeUrl(rawUrl);
  if (!url) return { error: '网址不合法，只支持 http/https' };

  const categoryId = input.category_id !== undefined
    ? toInt(input.category_id, 0)
    : existing?.category_id || 0;
  if (categoryId < 0) return { error: 'category_id 不合法' };
  if (categoryId !== 0) {
    const categories = await getCategories(env);
    if (!categories.some((c) => c.id === categoryId)) return { error: '分类不存在' };
  }

  const description = input.description !== undefined
    ? cleanString(input.description, 2000)
    : existing?.description || '';
  const iconRaw = input.icon !== undefined ? input.icon : existing?.icon || '';
  const icon = cleanString(iconRaw, 4000);
  if (icon && !/^(https?:\/\/|data:image\/(png|jpe?g|gif|webp|avif);base64,|\/)/i.test(icon)) {
    return { error: '图标地址不合法' };
  }

  let sort = input.sort !== undefined ? toInt(input.sort, 0) : existing?.sort;
  if (sort === undefined) sort = await nextSort(env, 'bookmarks', 'category_id', categoryId);

  const isPrivate = input.is_private !== undefined
    ? toBoolInt(input.is_private)
    : existing?.is_private || 0;
  return { value: { category_id: categoryId, title, url, description, icon, sort, is_private: isPrivate } };
}

async function handleCreateBookmark(request, env) {
  const body = await readBody(request);
  const { value, error } = await validateBookmarkInput(env, body, null);
  if (error) return fail(400, error);
  const now = new Date().toISOString();
  const result = await env.DB.prepare(
    `INSERT INTO bookmarks (category_id, title, url, description, icon, sort, is_private, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(value.category_id, value.title, value.url, value.description, value.icon, value.sort, value.is_private, now).run();
  const bookmark = { id: result.meta.last_row_id, ...value, created_at: now };
  return json({ ok: true, ...bookmark, bookmark }, 201);
}

async function handleUpdateBookmark(request, env, id) {
  const body = await readBody(request);
  const targetId = id || toInt(body.id, 0);
  if (!targetId) return fail(400, '缺少书签 id');
  const existing = (await getBookmarks(env)).find((b) => b.id === targetId);
  if (!existing) return fail(404, '书签不存在');
  const { value, error } = await validateBookmarkInput(env, body, existing);
  if (error) return fail(400, error);
  await env.DB.prepare(
    `UPDATE bookmarks SET category_id = ?, title = ?, url = ?, description = ?, icon = ?, sort = ?, is_private = ?
     WHERE id = ?`,
  ).bind(value.category_id, value.title, value.url, value.description, value.icon, value.sort, value.is_private, targetId).run();
  const bookmark = { id: targetId, ...value, created_at: existing.created_at };
  return json({ ok: true, ...bookmark, bookmark });
}

async function handleDeleteBookmark(request, env, id) {
  let targetId = id;
  if (!targetId) targetId = toInt(new URL(request.url).searchParams.get('id'), 0);
  if (!targetId) {
    const body = await readBody(request).catch(() => ({}));
    targetId = toInt(body.id, 0);
  }
  if (!targetId) return fail(400, '缺少书签 id');
  const result = await env.DB.prepare('DELETE FROM bookmarks WHERE id = ?').bind(targetId).run();
  if (!result.meta || result.meta.changes === 0) return fail(404, '书签不存在');
  return json({ ok: true });
}

// --- 设置 ------------------------------------------------------------------

async function handleGetSettings(env) {
  const settings = await getSettings(env);
  // 同时给扁平字段与 settings 包裹，方便前端/扩展任取一种读法。
  return json({ ok: true, ...settings, settings });
}

async function handlePutSettings(request, env) {
  const body = await readBody(request);
  const input = body.settings && typeof body.settings === 'object' ? body.settings : body;
  const entries = pickSettings(input);
  if (entries.length) await env.DB.batch(settingsUpsertStatements(env, entries));
  const settings = await getSettings(env);
  return json({ ok: true, ...settings, settings });
}

// --- 导出 ------------------------------------------------------------------

async function handleExport(request, env) {
  const url = new URL(request.url);
  const includePrivate = ['1', 'true', 'yes'].includes(
    String(url.searchParams.get('private') || '').toLowerCase(),
  );
  const [settings, categories, bookmarks] = [
    await getSettings(env),
    await getCategories(env),
    await getBookmarks(env),
  ];

  const hidden = includePrivate ? new Set() : privateCategoryIds(categories);
  // api_token 不进导出文件，避免备份外传时泄露调用凭证；恢复后需在后台重新填写。
  const exportSettings = { ...settings };
  delete exportSettings.api_token;

  return json({
    version: 1,
    exported_at: new Date().toISOString(),
    categories: categories.filter((c) => !hidden.has(c.id)),
    bookmarks: bookmarks
      .filter((b) => !hidden.has(b.category_id) && (includePrivate || !b.is_private))
      .map((b) => ({
        id: b.id,
        category_id: b.category_id,
        title: b.title,
        url: b.url,
        description: b.description,
        icon: b.icon,
        sort: b.sort,
        is_private: b.is_private ? 1 : 0,
        created_at: b.created_at,
      })),
    settings: exportSettings,
  });
}

// --- 导入 ------------------------------------------------------------------
// 仅支持本项目导出格式：
//   { categories:[{id,name,parent_id,sort,is_private}],
//     bookmarks:[{id,category_id,title,url,description,icon,sort}], settings:{...} }
// mode=replace 先清空分类/书签/待审投稿再写入；mode=merge 合并（同名同父分类复用、
// 同分类同网址书签跳过）。两种模式都重映射 id，父子与归属关系按映射修正。

function normalizeImportData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { error: '导入数据必须是 JSON 对象' };
  }
  const rawCategories = data.categories ?? [];
  const rawBookmarks = data.bookmarks ?? [];
  if (!Array.isArray(rawCategories) || !Array.isArray(rawBookmarks)) {
    return { error: '导入数据中的分类/书签必须是数组' };
  }

  const seenKeys = new Set();
  const categories = rawCategories.map((raw, index) => {
    const item = raw && typeof raw === 'object' ? raw : {};
    let key = item.id !== undefined && item.id !== null && item.id !== '' ? String(item.id) : `__cat_${index}`;
    if (seenKeys.has(key)) key = `__cat_${index}`; // 原 id 重复时给后者合成键，引用仍指向首个
    seenKeys.add(key);
    return {
      key,
      name: cleanString(item.name, 100) || '未命名分类',
      parentKey:
        item.parent_id !== undefined && item.parent_id !== null && String(item.parent_id) !== '0'
          ? String(item.parent_id)
          : null,
      is_private: toBoolInt(item.is_private),
      sort: item.sort !== undefined ? toInt(item.sort, index + 1) : index + 1,
    };
  });

  let skipped = 0;
  const bookmarks = [];
  rawBookmarks.forEach((raw, index) => {
    const item = raw && typeof raw === 'object' ? raw : {};
    const url = normalizeUrl(item.url);
    if (!url) {
      skipped += 1;
      return;
    }
    const categoryRef = item.category_id;
    let title = cleanString(item.title, 300);
    if (!title) {
      try {
        title = new URL(url).hostname;
      } catch {
        title = url;
      }
    }
    const icon = cleanString(item.icon, 4000);
    bookmarks.push({
      title,
      url,
      description: cleanString(item.description, 2000),
      icon: /^(https?:\/\/|data:image\/(png|jpe?g|gif|webp|avif);base64,|\/)/i.test(icon) ? icon : '',
      categoryKey:
        categoryRef !== undefined && categoryRef !== null && String(categoryRef) !== '0'
          ? String(categoryRef)
          : null,
      sort: item.sort !== undefined ? toInt(item.sort, index + 1) : index + 1,
      is_private: toBoolInt(item.is_private),
    });
  });

  // settings 可能是对象，也可能是 [{key, value}, ...] 数组形态。
  let settingsInput = null;
  if (Array.isArray(data.settings)) {
    settingsInput = {};
    for (const item of data.settings) {
      if (item && typeof item === 'object' && item.key) settingsInput[item.key] = item.value;
    }
  } else if (data.settings && typeof data.settings === 'object') {
    settingsInput = data.settings;
  }

  return { categories, bookmarks, settingsInput, skipped };
}

async function handleImport(request, env) {
  const body = await readBody(request);
  const data = body.data !== undefined ? body.data : body;
  const mode = body.mode === 'replace' ? 'replace' : 'merge';

  const normalized = normalizeImportData(data);
  if (normalized.error) return fail(400, normalized.error);
  const { categories, bookmarks, settingsInput } = normalized;
  let skipped = normalized.skipped;

  const existingCategories = mode === 'merge' ? await getCategories(env) : [];
  const existingBookmarks = mode === 'merge' ? await getBookmarks(env) : [];

  // 新 id 从现有最大值之后分配，显式写入，从而整批语句可一次 batch 原子执行。
  let nextCategoryId = existingCategories.reduce((max, c) => Math.max(max, c.id), 0) + 1;
  let nextBookmarkId = existingBookmarks.reduce((max, b) => Math.max(max, b.id), 0) + 1;

  const statements = [];
  if (mode === 'replace') {
    statements.push(
      env.DB.prepare('DELETE FROM bookmarks'),
      env.DB.prepare('DELETE FROM categories'),
      env.DB.prepare('DELETE FROM pending'),
      env.DB.prepare('DELETE FROM submission_history'),
    );
  }

  // 分类：按父级先就绪的顺序处理（导入数组未必父在子前）；merge 时同名同父复用已有分类。
  const idMap = new Map(); // 导入侧旧键 -> 落库 id
  const reusable = new Map(); // `${parent_id}\0${name}` -> 已有分类
  for (const c of existingCategories) reusable.set(`${c.parent_id}\0${c.name}`, c);

  let insertedCategories = 0;
  let reusedCategories = 0;
  const pendingCategories = [...categories];
  const knownKeys = new Set(categories.map((c) => c.key));

  const placeCategory = (cat, parentId) => {
    if (mode === 'merge') {
      const hit = reusable.get(`${parentId}\0${cat.name}`);
      if (hit) {
        idMap.set(cat.key, hit.id);
        reusedCategories += 1;
        // 导入侧标了私密而已有分类是公开时，收紧为私密，避免合并后意外公开。
        if (cat.is_private && !hit.is_private) {
          statements.push(
            env.DB.prepare('UPDATE categories SET is_private = 1 WHERE id = ?').bind(hit.id),
          );
          hit.is_private = 1;
        }
        return;
      }
    }
    const id = nextCategoryId;
    nextCategoryId += 1;
    idMap.set(cat.key, id);
    insertedCategories += 1;
    statements.push(
      env.DB.prepare('INSERT INTO categories (id, name, parent_id, sort, is_private) VALUES (?, ?, ?, ?, ?)')
        .bind(id, cat.name, parentId, cat.sort, cat.is_private),
    );
    reusable.set(`${parentId}\0${cat.name}`, { id, parent_id: parentId, name: cat.name, is_private: cat.is_private });
  };

  let progressed = true;
  while (pendingCategories.length && progressed) {
    progressed = false;
    for (let i = pendingCategories.length - 1; i >= 0; i -= 1) {
      const cat = pendingCategories[i];
      const parentReady =
        !cat.parentKey || cat.parentKey === cat.key || !knownKeys.has(cat.parentKey) || idMap.has(cat.parentKey);
      if (!parentReady) continue;
      const parentId = cat.parentKey && idMap.has(cat.parentKey) ? idMap.get(cat.parentKey) : 0;
      placeCategory(cat, parentId);
      pendingCategories.splice(i, 1);
      progressed = true;
    }
  }
  // 剩下的必然是父子成环，断环挂到顶层。
  for (const cat of pendingCategories) placeCategory(cat, 0);

  // 书签：merge 时同分类同网址跳过（库里已有或本次导入内重复都算）。
  const seenBookmarks = new Set(existingBookmarks.map((b) => `${b.category_id}\0${b.url}`));
  const now = new Date().toISOString();
  let insertedBookmarks = 0;
  for (const b of bookmarks) {
    const categoryId = b.categoryKey && idMap.has(b.categoryKey) ? idMap.get(b.categoryKey) : 0;
    const dedupeKey = `${categoryId}\0${b.url}`;
    if (mode === 'merge' && seenBookmarks.has(dedupeKey)) {
      skipped += 1;
      continue;
    }
    seenBookmarks.add(dedupeKey);
    const id = nextBookmarkId;
    nextBookmarkId += 1;
    insertedBookmarks += 1;
    statements.push(
      env.DB.prepare(
        `INSERT INTO bookmarks (id, category_id, title, url, description, icon, sort, is_private, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(id, categoryId, b.title, b.url, b.description, b.icon, b.sort, b.is_private || 0, now),
    );
  }

  // 设置随导入合并（api_token 不接受导入，避免备份文件改掉调用凭证）。
  if (settingsInput) {
    const { api_token: _ignored, ...rest } = settingsInput;
    statements.push(...settingsUpsertStatements(env, pickSettings(rest)));
  }

  if (statements.length) await env.DB.batch(statements);

  return json({
    ok: true,
    mode,
    imported: { categories: insertedCategories, bookmarks: insertedBookmarks },
    categories: insertedCategories,
    bookmarks: insertedBookmarks,
    reused_categories: reusedCategories,
    skipped,
  });
}

// --- 访客投稿 / 待审 ---------------------------------------------------------

async function handleSubmit(request, env, settings) {
  if (!settings.allow_submit) return fail(403, '站点未开启访客投稿');
  const body = await readBody(request);
  const title = cleanString(body.title ?? body.name, 300);
  const url = normalizeUrl(body.url);
  if (!title) return fail(400, '标题不能为空');
  if (!url) return fail(400, '网址不合法，只支持 http/https');
  const description = cleanString(body.description, 2000);
  const categoryId = toInt(body.category_id, 0);

  if (categoryId !== 0) {
    const categories = await getCategories(env);
    const target = categories.find((c) => c.id === categoryId);
    if (!target) return fail(400, '分类不存在');
    if (privateCategoryIds(categories).has(categoryId)) return fail(400, '不能投稿到私密分类');
  }

  const countRow = await env.DB.prepare('SELECT COUNT(*) AS n FROM pending').first();
  if (countRow && countRow.n >= 500) return fail(429, '待审投稿过多，请稍后再试');

  const duplicate = await env.DB.prepare('SELECT id FROM pending WHERE url = ?').bind(url).first();
  if (duplicate) return json({ ok: true, id: duplicate.id, duplicate: true });

  // INSERT ... WHERE NOT EXISTS 由单条 SQL 原子判重，避免并发投稿写入重复记录。
  const result = await env.DB.prepare(
    `INSERT INTO pending (title, url, description, category_id, created_at)
     SELECT ?, ?, ?, ?, ?
     WHERE NOT EXISTS (SELECT 1 FROM pending WHERE url = ?)`,
  ).bind(title, url, description, categoryId, new Date().toISOString(), url).run();
  if (!result.meta || result.meta.changes === 0) {
    const existing = await env.DB.prepare('SELECT id FROM pending WHERE url = ?').bind(url).first();
    if (existing) return json({ ok: true, id: existing.id, duplicate: true });
    return fail(409, '投稿冲突，请重试');
  }
  return json({ ok: true, id: result.meta.last_row_id }, 201);
}

async function handleListPending(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, title, url, description, category_id, created_at
     FROM pending ORDER BY created_at ASC, id ASC`,
  ).all();
  const pending = results || [];
  return json({ ok: true, pending, items: pending });
}

async function recordSubmissionHistory(env, item, status, bookmarkId) {
  await env.DB.prepare(
    `INSERT INTO submission_history
       (title, url, description, category_id, status, bookmark_id, submitted_at, reviewed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(item.title, item.url, item.description || '', item.category_id || 0,
    status, bookmarkId || null, item.created_at || null, new Date().toISOString()).run();
  // 历史记录只保留最近 500 条，避免无限增长（清理失败不影响主流程）
  await env.DB.prepare(
    `DELETE FROM submission_history WHERE id NOT IN
       (SELECT id FROM submission_history ORDER BY reviewed_at DESC, id DESC LIMIT 500)`,
  ).run().catch(() => {});
}

async function handleListSubmissionHistory(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, title, url, description, category_id, status, bookmark_id, submitted_at, reviewed_at
     FROM submission_history ORDER BY reviewed_at DESC, id DESC LIMIT 500`,
  ).all();
  const history = results || [];
  return json({ ok: true, history, items: history });
}

async function handleDeleteSubmissionHistory(env, id) {
  await env.DB.prepare('DELETE FROM submission_history WHERE id = ?').bind(id).run();
  return json({ ok: true, deleted: id });
}

async function handlePendingAction(request, env, id, action) {
  const item = await env.DB.prepare(
    'SELECT id, title, url, description, category_id, created_at FROM pending WHERE id = ?',
  ).bind(id).first();
  if (!item) return fail(404, '待审投稿不存在');

  if (action === 'reject') {
    // 先删待审记录并检查影响行数，保证并发下只有一次请求生效。
    const deleted = await env.DB.prepare('DELETE FROM pending WHERE id = ?').bind(id).run();
    if (!deleted.meta || deleted.meta.changes !== 1) return fail(404, '待审投稿不存在或已处理');
    try {
      await recordSubmissionHistory(env, item, 'rejected', null);
    } catch (e) {
      // 写历史失败时恢复待审记录
      await env.DB.prepare(
        'INSERT OR IGNORE INTO pending (id, title, url, description, category_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(item.id, item.title, item.url, item.description, item.category_id, item.created_at).run().catch(() => {});
      throw e;
    }
    return json({ ok: true, rejected: id });
  }

  // approve：可带覆盖字段（改分类/标题等），缺省用投稿原值。
  const body = await readBody(request).catch(() => ({}));
  const merged = {
    category_id: body.category_id !== undefined ? body.category_id : item.category_id,
    title: body.title !== undefined ? body.title : item.title,
    url: body.url !== undefined ? body.url : item.url,
    description: body.description !== undefined ? body.description : item.description,
    icon: body.icon !== undefined ? body.icon : '',
    sort: body.sort,
  };
  const { value, error } = await validateBookmarkInput(env, merged, null);
  if (error) return fail(400, error);

  // 先抢占式删除待审记录，避免并发审核重复生成书签和历史。
  const deleted = await env.DB.prepare('DELETE FROM pending WHERE id = ?').bind(id).run();
  if (!deleted.meta || deleted.meta.changes !== 1) return fail(404, '待审投稿不存在或已处理');

  const now = new Date().toISOString();
  let inserted;
  try {
    inserted = await env.DB.prepare(
      `INSERT INTO bookmarks (category_id, title, url, description, icon, sort, is_private, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(value.category_id, value.title, value.url, value.description, value.icon, value.sort, value.is_private, now).run();
    await recordSubmissionHistory(env,
      { title: value.title, url: value.url, description: value.description,
        category_id: value.category_id, created_at: item.created_at },
      'approved', inserted.meta.last_row_id);
  } catch (e) {
    // 写入失败时回滚已插入的书签，并把投稿放回待审，避免丢失或重复
    if (inserted && inserted.meta && inserted.meta.last_row_id) {
      await env.DB.prepare('DELETE FROM bookmarks WHERE id = ?').bind(inserted.meta.last_row_id).run().catch(() => {});
    }
    await env.DB.prepare(
      'INSERT OR IGNORE INTO pending (id, title, url, description, category_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(item.id, item.title, item.url, item.description, item.category_id, item.created_at).run().catch(() => {});
    throw e;
  }
  const bookmark = { id: inserted.meta.last_row_id, ...value, created_at: now };
  return json({ ok: true, approved: id, ...bookmark, bookmark }, 201);
}

// --- favicon -----------------------------------------------------------------
// 简单版：302 到 Google s2 favicon 服务（按域名取图，覆盖率比直抓 /favicon.ico 好）。


/* AI 生成书签描述：抓页面标题/meta 作依据，Workers AI 生成一句话中文介绍。
   需在 Pages 项目绑定 Workers AI（绑定名 AI）；未绑定返回明确提示。 */
// 判断主机名是否指向内网/环回/元数据等不应由服务端访问的地址。
function isBlockedHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost')
    || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (host === 'metadata.google.internal') return true;
  if (host.includes(':')) {
    return host === '::' || host === '::1'
      || host.startsWith('fc') || host.startsWith('fd')
      || host.startsWith('fe80') || host.startsWith('::ffff:');
  }
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  return a === 0 || a === 10 || a === 127
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 100 && b >= 64 && b <= 127)
    || a >= 224;
}

// 逐跳校验并限制响应大小的页面抓取，防止 SSRF 与超大响应占满内存。
async function fetchPageText(url, maxBytes = 60000) {
  let current = url;
  for (let hop = 0; hop < 4; hop += 1) {
    const parsed = new URL(current);
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || isBlockedHost(parsed.hostname)) {
      throw new Error('blocked url');
    }
    const res = await fetch(current, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BajaTab/1.0)' },
      redirect: 'manual',
      signal: AbortSignal.timeout(6000),
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) throw new Error('bad redirect');
      if (res.body) {
        try { await res.body.cancel(); } catch { /* 忽略 */ }
      }
      current = new URL(location, current).toString();
      continue;
    }
    if (!res.ok || !res.body) return '';
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      const slice = value.length > maxBytes - total ? value.subarray(0, maxBytes - total) : value;
      chunks.push(slice);
      total += slice.length;
      if (total >= maxBytes) {
        try { await reader.cancel(); } catch { /* 忽略 */ }
        break;
      }
    }
    const buf = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      buf.set(chunk, offset);
      offset += chunk.length;
    }
    return new TextDecoder().decode(buf);
  }
  throw new Error('too many redirects');
}

async function handleAiDescription(request, env) {
  if (!env.AI) {
    return fail(501, '未绑定 Workers AI：到 Cloudflare Pages 项目 Settings → Functions → Bindings 添加 Workers AI 绑定（变量名 AI）后重新部署');
  }
  const body = await readBody(request);
  const title = cleanString(body.title, 200);
  const url = normalizeUrl(body.url);
  if (!title && !url) return fail(400, '请先填写标题或 URL');

  let pageTitle = '';
  let pageDesc = '';
  if (url) {
    try {
      const html = await fetchPageText(url, 60000);
      const t = html.match(/<title[^>]*>([^<]{1,200})<\/title>/i);
      if (t) pageTitle = t[1].trim();
      const m = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{1,300})["']/i)
        || html.match(/<meta[^>]+content=["']([^"']{1,300})["'][^>]+name=["']description["']/i);
      if (m) pageDesc = m[1].trim();
    } catch (e) { /* 抓不到页面或地址被拦截时只凭标题和域名生成 */ }
  }

  const prompt = '为一个书签导航站写一句话中文描述，20-40字，只输出描述本身，不要引号、不要解释。\n'
    + '站点名称：' + (title || pageTitle || '未知') + '\n'
    + '网址：' + (url || '未知') + '\n'
    + (pageTitle && pageTitle !== title ? '页面标题：' + pageTitle + '\n' : '')
    + (pageDesc ? '页面自述：' + pageDesc + '\n' : '');
  try {
    const result = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
      messages: [
        { role: 'system', content: '你为书签导航站撰写简洁准确的中文站点描述。' },
        { role: 'user', content: prompt },
      ],
      max_tokens: 120,
    });
    const text = cleanString(result && result.response, 200).replace(/^["“]|["”]$/g, '');
    if (!text) return fail(502, 'AI 未返回内容，请重试');
    return json({ ok: true, description: text });
  } catch (e) {
    return fail(502, 'AI 调用失败：' + (e && e.message ? e.message : '未知错误'));
  }
}

function handleIcon(request) {
  const target = new URL(request.url).searchParams.get('url') || '';
  const normalized = normalizeUrl(target);
  if (!normalized) return fail(400, '缺少合法的 url 参数');
  const { hostname } = new URL(normalized);
  const location = ['baja-tab.pages.dev','v-tab.pages.dev','tab.708808.xyz'].includes(hostname) || hostname === new URL(request.url).hostname ? '/favicon.png' : `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`;
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      'Cache-Control': 'public, max-age=86400',
      ...CORS_HEADERS,
    },
  });
}

// ---------------------------------------------------------------------------
// 路由入口
// ---------------------------------------------------------------------------

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  // /api/public -> ['public']；/api/categories/3 -> ['categories', '3']
  const segments = url.pathname
    .replace(/^\/api\/?/, '')
    .split('/')
    .filter(Boolean)
    .map((s) => decodeURIComponent(s));

  try {
    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (segments.length === 0) {
      return json({ ok: true, name: 'baja-tab', version: 1 });
    }
    if (segments[0] === 'icon' && method === 'GET') {
      return handleIcon(request); // 不依赖 DB/KV，先行处理
    }

    if (!env.DB || !env.KV) {
      return fail(500, '服务端未绑定 D1(DB) / KV(KV)，请检查 Pages 的 Functions 绑定配置');
    }
    await ensureDb(env);

    const [head, second, third] = segments;

    // 公开接口
    if (head === 'public' && method === 'GET') return handlePublic(request, env);
    if (head === 'setup' && method === 'POST') return handleSetup(request, env);
    if (head === 'login' && method === 'POST') return handleLogin(request, env);
    if (head === 'logout' && method === 'POST') return handleLogout(request, env);
    if (head === 'submit' && method === 'POST') {
      return handleSubmit(request, env, await getSettings(env));
    }
    if (head === 'me' && method === 'GET') {
      const auth = await getAuthState(request, env, await getSettings(env));
      return json({ ok: true, authed: auth.authed, needsSetup: auth.needsSetup });
    }

    // 以下接口需登录（session cookie 或 Bearer api_token）
    const settings = await getSettings(env);
    const auth = await getAuthState(request, env, settings);
    if (!auth.authed) {
      return fail(401, auth.needsSetup ? '尚未设置管理员密码' : '未登录', {
        authed: false,
        needsSetup: auth.needsSetup,
      });
    }

    if (head === 'categories') {
      const id = second ? toInt(second, 0) : 0;
      if (method === 'GET') {
        const categories = await getCategories(env);
        const bookmarks = await getBookmarks(env);
        const counts = new Map();
        for (const b of bookmarks) counts.set(b.category_id, (counts.get(b.category_id) || 0) + 1);
        return json({
          ok: true,
          categories: categories.map((c) => ({ ...c, count: counts.get(c.id) || 0 })),
        });
      }
      if (method === 'POST' && !second) return handleCreateCategory(request, env);
      if (method === 'PUT') return handleUpdateCategory(request, env, id);
      if (method === 'DELETE') return handleDeleteCategory(request, env, id);
      return fail(405, '方法不允许');
    }

    if (head === 'bookmarks') {
      const id = second ? toInt(second, 0) : 0;
      if (method === 'GET') {
        const bookmarks = await getBookmarks(env);
        return json({ ok: true, bookmarks });
      }
      if (method === 'POST' && !second) return handleCreateBookmark(request, env);
      if (method === 'PUT') return handleUpdateBookmark(request, env, id);
      if (method === 'DELETE') return handleDeleteBookmark(request, env, id);
      return fail(405, '方法不允许');
    }

    if (head === 'settings') {
      if (method === 'GET') return handleGetSettings(env);
      if (method === 'PUT' || method === 'POST') return handlePutSettings(request, env);
      return fail(405, '方法不允许');
    }

    if (head === 'ai-description' && method === 'POST') return handleAiDescription(request, env);
    if (head === 'export' && method === 'GET') return handleExport(request, env);
    if (head === 'import' && method === 'POST') return handleImport(request, env);

    if (head === 'pending') {
      if (method === 'GET' && second === 'history') return handleListSubmissionHistory(env);
      if (method === 'DELETE' && second === 'history' && third) {
        return handleDeleteSubmissionHistory(env, toInt(third, 0));
      }
      if (method === 'GET' && !second) return handleListPending(env);
      const id = second ? toInt(second, 0) : 0;
      if (method === 'POST' && id && (third === 'approve' || third === 'reject')) {
        return handlePendingAction(request, env, id, third);
      }
      if (method === 'DELETE' && id) return handlePendingAction(request, env, id, 'reject');
      return fail(405, '方法不允许');
    }

    return fail(404, '接口不存在');
  } catch (err) {
    console.error('baja-tab api error:', err);
    if (err && err.status) return fail(err.status, err.message);
    return fail(500, '服务器内部错误');
  }
}
