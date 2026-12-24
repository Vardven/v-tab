'use strict';
/* V Tab（微书签管理） 后台（原创实现）
 * 依赖 ../js/shared.js 提供的 window.BajaShared.DEFAULT_SETTINGS / ENGINES（按契约只读引用）。
 * 若 shared.js 尚未就绪，则用契约默认值兜底，保证后台可用。 */
(function () {
  var Shared = window.BajaShared || {};

  var FALLBACK_DEFAULTS = {
    site_name: 'V Tab（微书签管理）', site_description: '', logo_url: '',
    github_url: 'https://github.com/Vardven/v-tab',
    show_clock: true, clock_size: 64, clock_color: '', clock_opacity: 100,
    clock_shadow: true, clock_bold: true,
    hitokoto_custom: '', hide_hitokoto: false, hitokoto_brackets: true,
    screensaver_shadow: true, screensaver_bold: true,
    show_category_count: true, category_position: 'below_search',
    category_flow: 'single', remember_category: false,
    search_enabled: true, card_style: 'style2', grid_cols: 5, mobile_grid_cols: 2,
    card_animation: 'slideUp', respect_reduced_motion: false,
    wallpaper: '', wallpaper_mobile: '', blur: 0, blur_mobile: '',
    dark_mode: 'auto',
    title_size: 28, hitokoto_size: 16, hitokoto_color: '', hitokoto_font: '', clock_font: '', clock_jump: true, clock_size_minimal: 0, clock_seconds: true, clock_show_date: true, clock_lunar: true, clock_weekday: true,  card_title_size: 15, card_desc_size: 13,
    allow_submit: false, api_token: ''
  };
  var DEFAULT_SETTINGS = Object.assign({}, FALLBACK_DEFAULTS, Shared.DEFAULT_SETTINGS || {});

  var FALLBACK_ENGINES = [
    { id: 'site', name: '站内', icon: '⌂' },
    { id: 'google', name: 'Google', icon: 'G' },
    { id: 'baidu', name: 'Baidu', icon: '百' },
    { id: 'bing', name: 'Bing', icon: 'B' },
    { id: 'github', name: 'GitHub', icon: '🐙' }
  ];

  /* ENGINES 兼容数组 / 对象两种形态，统一成 [{id,name,icon}] */
  function normalizeEngines(raw) {
    var list = [];
    if (Array.isArray(raw)) {
      raw.forEach(function (e, i) {
        if (!e) return;
        if (typeof e === 'string') { list.push({ id: e, name: e, icon: '' }); return; }
        list.push({
          id: String(e.id || e.key || e.name || i),
          name: String(e.name || e.label || e.id || ('引擎' + (i + 1))),
          icon: e.icon || e.logo || e.favicon || ''
        });
      });
    } else if (raw && typeof raw === 'object') {
      Object.keys(raw).forEach(function (k) {
        var e = raw[k] || {};
        if (typeof e === 'string') { list.push({ id: k, name: k, icon: '' }); return; }
        list.push({ id: k, name: String(e.name || e.label || k), icon: e.icon || e.logo || e.favicon || '' });
      });
    }
    return list.length ? list : FALLBACK_ENGINES.slice();
  }
  var ENGINES = normalizeEngines(Shared.ENGINES);

  /* ---------- 设置表单元数据（覆盖契约全部设置键） ---------- */
  var SETTINGS_GROUPS = [
    {
      title: '全局设置', global: true, hint: '两端共用，只在桌面端设置里改：站名、描述、品牌入口、投稿与扩展 Token。描述会作为浏览器标题后缀，并在访客首次打开时以站点公告弹窗展示。',
      fields: [
        { key: 'site_name', label: '站点名称', type: 'text', placeholder: 'V Tab（微书签管理）' },
        { key: 'site_description', label: '站点描述 / 公告内容', type: 'textarea', placeholder: '留空则不弹公告；填写后访客首次打开会看到站点公告' },
        { key: 'logo_url', label: 'Logo 图片链接', type: 'text', placeholder: '留空显示文字站名，填写链接显示图片', help: '左上角 Logo：填链接显示图片，留空显示文字站名。' },
        { key: 'github_url', label: 'GitHub 链接', type: 'text', placeholder: 'https://github.com/…' },
        { key: 'global_font', label: '全局字体', type: 'font', help: '全站默认字体；时钟/一言单独设置字体时以各自为准。' },
        { key: 'allow_submit', label: '允许访客投稿', type: 'switch', help: '开启后访客可提交书签，投稿进入「待审投稿」审核。' },
        { key: 'api_token', label: 'API Token', type: 'token', help: '供浏览器扩展同步使用：请求头 Authorization: Bearer <Token>。留空则禁用 Token 鉴权。保存后生效，请勿泄露。' }
      ]
    },
    {
      title: '时钟', hint: '首页时钟的外观与显示项。',
      fields: [
        { key: 'show_clock', label: '显示时钟', type: 'switch' },
        { key: 'clock_size', label: '时钟字号', type: 'range', min: 32, max: 96, step: 1, unit: 'px' },
        { key: 'clock_color', label: '时钟颜色', type: 'color', help: '留空跟随主题色（壁纸主题色）；日期行颜色跟随时钟。' },
        { key: 'clock_opacity', label: '时钟不透明度', type: 'range', min: 10, max: 100, step: 1, unit: '%' },
        { key: 'clock_shadow', label: '时钟阴影', type: 'switch' },
        { key: 'clock_bold', label: '时钟粗体', type: 'switch' },
        { key: 'clock_font', label: '时钟字体', type: 'font' },
        { key: 'clock_jump', label: '数字跳跃', type: 'switch', help: '每秒变化的数字上下滚动翻转。' },
        { key: 'clock_size_minimal', label: '极简模式时钟字号', type: 'range', min: 0, max: 140, step: 1, unit: 'px', help: '0 表示跟随时钟字号。' },
        { key: 'clock_seconds', label: '显示秒', type: 'switch' },
        { key: 'clock_show_date', label: '显示日期', type: 'switch' },
        { key: 'clock_lunar', label: '显示农历', type: 'switch' },
        { key: 'clock_weekday', label: '显示星期', type: 'switch' },
        { key: 'title_size', label: '站点名称字号', type: 'range', min: 16, max: 48, step: 1, unit: 'px', help: '控制左上角文字 Logo 的大小。' }
      ]
    },
    {
      title: '屏保与一言', hint: '底部一言与全屏屏保的外观。',
      fields: [
        { key: 'hitokoto_custom', label: '自定义一言', type: 'text', placeholder: '留空使用一言接口；填写则固定显示这句', help: '纯文本展示，不跳转。' },
        { key: 'hitokoto_size', label: '一言字号', type: 'range', min: 12, max: 24, step: 1, unit: 'px' },
        { key: 'hitokoto_color', label: '一言颜色', type: 'color', help: '留空跟随主题色（壁纸主题色）。' },
        { key: 'hitokoto_font', label: '一言字体', type: 'font' },
        { key: 'hide_hitokoto', label: '隐藏一言', type: 'switch' },
        { key: 'hitokoto_brackets', label: '一言括号', type: 'switch', help: '一言两侧加「 」括号，桌面端与手机端独立控制。' },
        { key: 'screensaver_shadow', label: '屏保阴影', type: 'switch', help: '全屏屏保中时间与一言的阴影。' },
        { key: 'screensaver_bold', label: '屏保粗体', type: 'switch' }
      ]
    },
    {
      title: '分类与搜索', hint: '分类胶囊的位置、排布与搜索框。',
      fields: [
        { key: 'show_category_count', label: '分类显示书签数量', type: 'switch', help: '如「工作（2）」。' },
        {
          key: 'category_position', label: '分类位置', type: 'select',
          options: [['below_search', '搜索框下方'], ['left', '左侧竖排']]
        },
        {
          key: 'category_flow', label: '分类排布', type: 'select',
          options: [['single', '单行横滚'], ['multi', '多行换行']]
        },
        { key: 'remember_category', label: '记住上次分类', type: 'switch', help: '下次打开恢复上次选中的分类。' },
        { key: 'search_enabled', label: '显示搜索框', type: 'switch', help: '含站内与站外搜索引擎切换。' }
      ]
    },
    {
      title: '书签卡片', hint: '卡片样式、列数与入场动画。',
      fields: [
        {
          key: 'card_style', label: '卡片样式', type: 'select',
          options: [['style1', '样式一（图标居中）'], ['style2', '样式二（图标＋描述）'], ['style3', '样式三（左侧色条）']]
        },
        { key: 'grid_cols', only: 'desktop', label: '桌面端列数', type: 'range', min: 2, max: 8, step: 1, unit: '列' },
        { key: 'mobile_grid_cols', only: 'mobile', label: '手机端列数', type: 'range', min: 1, max: 4, step: 1, unit: '列' },
        { key: 'card_title_size', label: '卡片标题字号', type: 'range', min: 12, max: 20, step: 1, unit: 'px' },
        { key: 'card_desc_size', label: '卡片描述字号', type: 'range', min: 11, max: 18, step: 1, unit: 'px' },
        {
          key: 'card_animation', label: '卡片动画', type: 'select',
          help: '点选后右侧预览立即播放，不受下方减弱动效开关影响。',
          options: [
            ['slideUp', '上滑 slideUp'], ['fadeIn', '淡入 fadeIn'], ['radial', '缩放 radial'],
            ['slideLeft', '左滑 slideLeft'], ['slideRight', '右滑 slideRight'],
            ['converge', '汇聚 converge'], ['flip', '翻转 flip'], ['random', '随机 random']
          ]
        },
        { key: 'respect_reduced_motion', label: '跟随系统减弱动效', type: 'switch', help: '开启后，系统关闭动画时首页卡片动画一并停用（后台预览始终播放）。' }
      ]
    },
    {
      title: '壁纸与外观', hint: '桌面 / 手机壁纸与虚化可分别设置，夜间模式三档。',
      fields: [
        { key: 'wallpaper', only: 'desktop', label: '桌面壁纸链接', type: 'text', placeholder: '图片 URL，留空使用纯色背景' },
        { key: 'wallpaper_mobile', only: 'mobile', label: '手机壁纸链接', type: 'text', placeholder: '留空跟随桌面壁纸' },
        { key: 'blur', only: 'desktop', label: '桌面壁纸虚化', type: 'range', min: 0, max: 30, step: 1, unit: 'px' },
        { key: 'blur_mobile', only: 'mobile', label: '手机壁纸虚化', type: 'blurMobile', min: 0, max: 30, step: 1, unit: 'px', help: '勾选「跟随桌面」则与桌面虚化一致。' },
        {
          key: 'dark_mode', label: '夜间模式', type: 'select',
          options: [['auto', '跟随系统'], ['light', '浅色'], ['dark', '深色']]
        }
      ]
    }
  ];

  var state = {
    needsSetup: false,
    authed: false,
    categories: [],
    bookmarks: [],
    pending: [],
    history: [],
    settings: Object.assign({}, DEFAULT_SETTINGS),
    draft: Object.assign({}, DEFAULT_SETTINGS),
    page: 'bookmarks',
    editMode: 'desktop',
    draftMobile: {},
    importData: null,
    importFileName: ''
  };

  /* ---------- 工具 ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function isUrlLike(v) { return /^(https?:)?\/\//i.test(String(v || '')) || /^data:image\//i.test(String(v || '')); }
  function sortBySort(list) {
    return list.slice().sort(function (a, b) {
      var d = (Number(a.sort) || 0) - (Number(b.sort) || 0);
      if (d !== 0) return d;
      return (Number(a.id) || 0) - (Number(b.id) || 0);
    });
  }
  function categoryById(id) {
    return state.categories.filter(function (c) { return String(c.id) === String(id); })[0] || null;
  }
  function categoryName(id) {
    var c = categoryById(id);
    return c ? c.name : '未分类';
  }
  function bookmarkCountOf(catId) {
    return state.bookmarks.filter(function (b) { return String(b.category_id) === String(catId); }).length;
  }

  function toast(msg, kind) {
    var el = document.createElement('div');
    el.className = 'toast' + (kind ? ' toast--' + kind : '');
    el.textContent = msg;
    $('#toastRoot').appendChild(el);
    setTimeout(function () { el.remove(); }, 3400);
  }

  function api(path, options) {
    options = options || {};
    var init = {
      method: options.method || 'GET',
      credentials: 'same-origin',
      headers: {}
    };
    if (options.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }
    return fetch(path, init).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        if (text) { try { data = JSON.parse(text); } catch (e) { data = null; } }
        if (!res.ok) {
          var err = new Error((data && data.error) || ('请求失败（' + res.status + '）'));
          err.status = res.status;
          if (res.status === 401 && state.authed && !options.keepAuth) {
            state.authed = false;
            showAuth(false);
            toast('登录已过期，请重新登录', 'error');
          }
          throw err;
        }
        return data;
      });
    });
  }

  /* ---------- 通用弹窗 ---------- */
  var modalOnClose = null;
  function openModal(title, bodyHtml, footButtons) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = bodyHtml;
    var foot = $('#modalFoot');
    foot.innerHTML = '';
    (footButtons || []).forEach(function (btn) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn' + (btn.kind ? ' btn-' + btn.kind : '');
      b.textContent = btn.label;
      b.addEventListener('click', function () { btn.onClick && btn.onClick(b); });
      foot.appendChild(b);
    });
    $('#modalBackdrop').hidden = false;
    var first = $('#modalBody input, #modalBody select, #modalBody textarea');
    if (first) setTimeout(function () { first.focus(); if (first.select) first.select(); }, 30);
  }
  function closeModal() {
    $('#modalBackdrop').hidden = true;
    $('#modalBody').innerHTML = '';
    $('#modalFoot').innerHTML = '';
    if (modalOnClose) { var fn = modalOnClose; modalOnClose = null; fn(); }
  }
  function confirmModal(title, message, confirmLabel, onConfirm) {
    openModal(title, '<p style="margin:4px 0 10px">' + esc(message) + '</p>', [
      { label: '取消', onClick: closeModal },
      {
        label: confirmLabel || '确定', kind: 'danger',
        onClick: function (btn) { btn.disabled = true; onConfirm(btn); }
      }
    ]);
  }
  $('#modalCloseBtn').addEventListener('click', closeModal);
  $('#modalBackdrop').addEventListener('click', function (e) {
    if (e.target === this) closeModal();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('#modalBackdrop').hidden) closeModal();
  });

  /* ---------- 登录 / 首次设置 ---------- */
  function showAuth(needsSetup) {
    state.needsSetup = !!needsSetup;
    $('#bootView').hidden = true;
    $('#appView').hidden = true;
    $('#authView').hidden = false;
    $('#authTitle').textContent = needsSetup ? '设置管理员密码' : '管理员登录';
    $('#authHint').textContent = needsSetup
      ? '首次使用，请为后台设置一个管理员密码（至少 6 位）。设置后将自动登录。'
      : '输入管理员密码进入后台。';
    $('#authConfirmField').hidden = !needsSetup;
    $('#authPassword').autocomplete = needsSetup ? 'new-password' : 'current-password';
    $('#authSubmit').textContent = needsSetup ? '设置并进入后台' : '登录';
    $('#authError').hidden = true;
    setTimeout(function () { $('#authPassword').focus(); }, 30);
  }

  function authError(msg) {
    var el = $('#authError');
    el.textContent = msg;
    el.hidden = false;
  }

  $('#authForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var password = $('#authPassword').value;
    var submitBtn = $('#authSubmit');
    $('#authError').hidden = true;

    if (state.needsSetup) {
      if (password.length < 6) { authError('密码至少 6 位。'); return; }
      if (password !== $('#authPasswordConfirm').value) { authError('两次输入的密码不一致。'); return; }
    }
    submitBtn.disabled = true;

    var chain;
    if (state.needsSetup) {
      chain = api('/api/setup', { method: 'POST', body: { password: password }, keepAuth: true })
        .then(function () {
          return api('/api/login', { method: 'POST', body: { password: password }, keepAuth: true });
        });
    } else {
      chain = api('/api/login', { method: 'POST', body: { password: password }, keepAuth: true });
    }
    chain.then(function () {
      $('#authPassword').value = '';
      $('#authPasswordConfirm').value = '';
      return enterApp();
    }).catch(function (err) {
      if (state.needsSetup && err.status === 409) {
        showAuth(false);
        authError('管理员密码已设置，请直接登录。');
      } else {
        authError(err.message || '操作失败，请重试。');
      }
    }).then(function () { submitBtn.disabled = false; });
  });

  $('#logoutBtn').addEventListener('click', function () {
    api('/api/logout', { method: 'POST', body: {}, keepAuth: true })
      .catch(function () { /* 即使请求失败也回到登录页 */ })
      .then(function () {
        state.authed = false;
        showAuth(false);
        toast('已退出登录');
      });
  });

  /* ---------- 数据加载 ---------- */
  function normalizeList(data, key) {
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data[key])) return data[key];
    if (data && Array.isArray(data.items)) return data.items;
    return [];
  }

  /* 服务端可能把开关存成 1/0、数字存成字符串，统一按默认值类型规范化 */
  function normalizeSettings(raw) {
    var out = Object.assign({}, DEFAULT_SETTINGS, raw || {});
    Object.keys(DEFAULT_SETTINGS).forEach(function (k) {
      var def = DEFAULT_SETTINGS[k];
      if (typeof def === 'boolean') {
        out[k] = out[k] === true || out[k] === 1 || out[k] === '1' || out[k] === 'true';
      } else if (typeof def === 'number' && out[k] !== '' && out[k] != null) {
        var n = Number(out[k]);
        out[k] = isNaN(n) ? def : n;
      } else if (k === 'blur_mobile' && out[k] !== '' && out[k] != null) {
        var m = Number(out[k]);
        out[k] = isNaN(m) ? '' : m;
      }
    });
    return out;
  }

  function applyPublicData(data) {
    if (!data) return;
    if (Array.isArray(data.categories)) state.categories = data.categories;
    if (Array.isArray(data.bookmarks)) state.bookmarks = data.bookmarks;
    if (data.settings && typeof data.settings === 'object') {
      state.settings = normalizeSettings(data.settings);
      state.draft = Object.assign({}, state.settings);
      state.draftMobile = parseMobileOverrides(state.settings.mobile_overrides);
    }
  }

  function loadAll() {
    return api('/api/public').then(function (data) {
      applyPublicData(data);
      /* 全量设置（含 api_token 等）以登录态接口为准，失败则沿用 public 的 */
      return api('/api/settings').then(function (res) {
        var s = res && res.settings && typeof res.settings === 'object' ? res.settings : res;
        if (s && typeof s === 'object' && !Array.isArray(s)) {
          state.settings = normalizeSettings(s);
          state.draft = Object.assign({}, state.settings);
          state.draftMobile = parseMobileOverrides(state.settings.mobile_overrides);
        }
      }).catch(function () { /* 忽略 */ });
    }).then(function () {
      renderAll();
      loadPending(true);
    });
  }

  function enterApp() {
    state.authed = true;
    $('#bootView').hidden = true;
    $('#authView').hidden = true;
    $('#appView').hidden = false;
    return loadAll().catch(function (err) {
      toast('数据加载失败：' + err.message, 'error');
      renderAll();
    });
  }

  function boot() {
    api('/api/public', { keepAuth: true }).then(function (data) {
      data = data || {};
      applyPublicData(data);
      if (data.needsSetup) { showAuth(true); return; }
      if (data.authed) { enterApp(); return; }
      /* public 未给出登录态时再问一次 /api/me */
      return api('/api/me', { keepAuth: true }).then(function (me) {
        if (me && me.authed) enterApp();
        else showAuth(false);
      }).catch(function () { showAuth(false); });
    }).catch(function () {
      /* 后端未就绪时退到登录页，登录请求会给出具体错误 */
      showAuth(false);
    });
  }

  /* ---------- 左侧导航 ---------- */
  $$('.side-nav-item').forEach(function (item) {
    item.addEventListener('click', function () { switchPage(item.dataset.page); });
  });
  function switchPage(page) {
    state.page = page;
    $$('.side-nav-item').forEach(function (i) {
      i.classList.toggle('is-active', i.dataset.page === page);
    });
    $$('.page').forEach(function (p) {
      p.classList.toggle('is-active', p.id === 'page-' + page);
    });
    if (page === 'pending') loadPending(false);
    if (page === 'settings') renderPreview();
  }

  function renderNavCounts() {
    $('#navCountBookmarks').textContent = state.bookmarks.length || '';
    $('#navCountCategories').textContent = state.categories.length || '';
    var badge = $('#navCountPending');
    badge.hidden = !state.pending.length;
    badge.textContent = state.pending.length;
    $('#sidebarSiteName').textContent = state.settings.site_name || 'V Tab（微书签管理）';
  }

  function renderAll() {
    renderNavCounts();
    renderBookmarkFilter();
    renderBookmarks();
    renderCategories();
    buildSettingsForm();
    renderPreview();
    renderPending();
    updateDirtyUI();
  }

  /* ---------- 排序（同组内上移 / 下移） ---------- */
  function moveInGroup(sortedGroup, item, dir, endpoint, after) {
    var idx = sortedGroup.findIndex(function (x) { return String(x.id) === String(item.id); });
    var swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sortedGroup.length) return;
    /* 先把整组 sort 规范成 0,10,20… 再交换，避免 sort 相同换不动 */
    var ordered = sortedGroup.slice();
    var tmp = ordered[idx]; ordered[idx] = ordered[swapIdx]; ordered[swapIdx] = tmp;
    var updates = [];
    ordered.forEach(function (x, i) {
      var nextSort = i * 10;
      if (Number(x.sort) !== nextSort) updates.push({ item: x, sort: nextSort });
    });
    Promise.all(updates.map(function (u) {
      var body = Object.assign({}, u.item, { sort: u.sort });
      delete body.count;
      return api(endpoint + '/' + encodeURIComponent(u.item.id), { method: 'PUT', body: body })
        .then(function () { u.item.sort = u.sort; });
    })).then(function () {
      after();
    }).catch(function (err) {
      toast('排序保存失败：' + err.message, 'error');
      loadAll();
    });
  }

  /* ---------- 书签管理 ---------- */
  function renderBookmarkFilter() {
    var sel = $('#bookmarkCategoryFilter');
    var current = sel.value;
    sel.innerHTML = '<option value="">全部分类</option>' + sortBySort(state.categories).map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.name) +
        (c.is_private ? '（私密）' : '') + '</option>';
    }).join('');
    sel.value = current;
    if (sel.value !== current) sel.value = '';
  }

  function iconHtml(icon, title) {
    if (icon && isUrlLike(icon)) {
      return '<span class="row-icon"><img src="' + esc(icon) + '" alt="" loading="lazy" onerror="this.remove()"></span>';
    }
    var letter = icon && String(icon).length <= 2 ? String(icon)
      : (String(title || '?').trim().charAt(0) || '?').toUpperCase();
    return '<span class="row-icon">' + esc(letter) + '</span>';
  }

  function siblingsOfBookmark(b) {
    return sortBySort(state.bookmarks.filter(function (x) {
      return String(x.category_id) === String(b.category_id);
    }));
  }

  function renderBookmarks() {
    var q = $('#bookmarkSearch').value.trim().toLowerCase();
    var catFilter = $('#bookmarkCategoryFilter').value;
    var list = sortBySort(state.bookmarks).filter(function (b) {
      if (catFilter && String(b.category_id) !== String(catFilter)) return false;
      if (!q) return true;
      return [b.title, b.url, b.description].some(function (v) {
        return String(v || '').toLowerCase().indexOf(q) !== -1;
      });
    });
    $('#bookmarkCountText').textContent = '共 ' + list.length + ' 个' +
      (list.length !== state.bookmarks.length ? '（全部 ' + state.bookmarks.length + ' 个）' : '');
    $('#bookmarkEmpty').hidden = list.length > 0;

    $('#bookmarkList').innerHTML = list.map(function (b) {
      var siblings = siblingsOfBookmark(b);
      var idx = siblings.findIndex(function (x) { return String(x.id) === String(b.id); });
      var cat = categoryById(b.category_id);
      return '<div class="list-row" data-id="' + esc(b.id) + '">' +
        iconHtml(b.icon, b.title) +
        '<div class="row-main">' +
          '<div class="row-title"><a href="' + esc(b.url) + '" target="_blank" rel="noopener noreferrer">' +
            esc(b.title || b.url) + '</a>' +
            '<span class="badge">' + esc(categoryName(b.category_id)) + '</span>' +
            (cat && cat.is_private ? '<span class="badge badge--private">私密</span>' : '') +
          '</div>' +
          '<div class="row-sub">' + esc(b.url) +
            (b.description ? ' · ' + esc(b.description) : '') + '</div>' +
        '</div>' +
        '<div class="row-actions">' +
          '<button type="button" class="icon-btn" data-act="up" title="上移"' + (idx <= 0 ? ' disabled' : '') + '>↑</button>' +
          '<button type="button" class="icon-btn" data-act="down" title="下移"' + (idx >= siblings.length - 1 ? ' disabled' : '') + '>↓</button>' +
          '<button type="button" class="icon-btn" data-act="edit" title="编辑">✎</button>' +
          '<button type="button" class="icon-btn icon-btn--danger" data-act="delete" title="删除">🗑</button>' +
        '</div></div>';
    }).join('');
  }

  $('#bookmarkSearch').addEventListener('input', renderBookmarks);
  $('#bookmarkCategoryFilter').addEventListener('change', renderBookmarks);
  $('#addBookmarkBtn').addEventListener('click', function () { openBookmarkForm(null); });

  $('#bookmarkList').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    var row = e.target.closest('.list-row');
    var b = state.bookmarks.filter(function (x) { return String(x.id) === row.dataset.id; })[0];
    if (!b) return;
    var act = btn.dataset.act;
    if (act === 'edit') openBookmarkForm(b);
    else if (act === 'delete') {
      confirmModal('删除书签', '确定删除书签「' + (b.title || b.url) + '」吗？此操作不可撤销。', '删除', function () {
        api('/api/bookmarks/' + encodeURIComponent(b.id), { method: 'DELETE' }).then(function () {
          state.bookmarks = state.bookmarks.filter(function (x) { return String(x.id) !== String(b.id); });
          closeModal(); renderNavCounts(); renderBookmarks(); renderCategories(); renderPreview();
          toast('书签已删除', 'ok');
        }).catch(function (err) { toast('删除失败：' + err.message, 'error'); closeModal(); });
      });
    } else if (act === 'up' || act === 'down') {
      moveInGroup(siblingsOfBookmark(b), b, act === 'up' ? -1 : 1, '/api/bookmarks', renderBookmarks);
    }
  });

  function categoryOptionsHtml(selectedId, excludeIds) {
    excludeIds = excludeIds || [];
    var rows = [];
    (function walk(parentId, depth) {
      sortBySort(state.categories.filter(function (c) {
        return String(c.parent_id || '') === String(parentId || '');
      })).forEach(function (c) {
        var disabled = excludeIds.indexOf(String(c.id)) !== -1;
        rows.push('<option value="' + esc(c.id) + '"' +
          (String(c.id) === String(selectedId) ? ' selected' : '') +
          (disabled ? ' disabled' : '') + '>' +
          esc(new Array(depth + 1).join('　') + (depth ? '└ ' : '') + c.name) +
          (c.is_private ? '（私密）' : '') + '</option>');
        walk(c.id, depth + 1);
      });
    })('', 0);
    return rows.join('');
  }

  function openBookmarkForm(b) {
    var isEdit = !!b;
    if (!state.categories.length) {
      toast('请先在「分类管理」里新增一个分类', 'error');
      switchPage('categories');
      return;
    }
    openModal(isEdit ? '编辑书签' : '新增书签',
      '<label class="field"><span>标题 *</span><input id="bmTitle" type="text" value="' + esc(b ? b.title : '') + '" placeholder="站点名称"></label>' +
      '<label class="field"><span>URL *</span><input id="bmUrl" type="url" value="' + esc(b ? b.url : '') + '" placeholder="https://example.com"></label>' +
      '<label class="field"><span>描述</span><span class="field-row"><input id="bmDesc" type="text" value="' + esc(b ? b.description : '') + '" placeholder="一句话介绍（可选）">' +
      '<button type="button" class="btn btn-ghost btn-sm" id="bmAiDesc">✨ AI 生成</button></span></label>' +
      '<label class="field"><span>分类 *</span><select id="bmCategory">' +
        categoryOptionsHtml(b ? b.category_id : ($('#bookmarkCategoryFilter').value || '')) + '</select></label>' +
      '<label class="field"><span>图标</span><input id="bmIcon" type="text" value="' + esc(b ? b.icon : '') + '" placeholder="图标图片链接，留空自动抓取 favicon"></label>' +
      '<label class="check-row"><input type="checkbox" id="bmPrivate"' + (b && b.is_private ? ' checked' : '') + '><span>私密书签（未登录访客不可见）</span></label>',
      [
        { label: '取消', onClick: closeModal },
        {
          label: isEdit ? '保存' : '添加', kind: 'primary',
          onClick: function (btn) {
            var title = $('#bmTitle').value.trim();
            var url = $('#bmUrl').value.trim();
            if (!title || !url) { toast('标题和 URL 不能为空', 'error'); return; }
            if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) url = 'https://' + url;
            var categoryId = $('#bmCategory').value;
            var siblings = state.bookmarks.filter(function (x) {
              return String(x.category_id) === String(categoryId);
            });
            var body = {
              title: title, url: url,
              description: $('#bmDesc').value.trim(),
              category_id: isNaN(Number(categoryId)) ? categoryId : Number(categoryId),
              icon: $('#bmIcon').value.trim(),
              is_private: $('#bmPrivate').checked ? 1 : 0,
              sort: isEdit ? (Number(b.sort) || 0)
                : (siblings.length ? Math.max.apply(null, siblings.map(function (x) { return Number(x.sort) || 0; })) + 10 : 0)
            };
            btn.disabled = true;
            var req = isEdit
              ? api('/api/bookmarks/' + encodeURIComponent(b.id), { method: 'PUT', body: body })
              : api('/api/bookmarks', { method: 'POST', body: body });
            req.then(function () {
              closeModal();
              toast(isEdit ? '书签已保存' : '书签已添加', 'ok');
              return loadAll();
            }).catch(function (err) {
              btn.disabled = false;
              toast('保存失败：' + err.message, 'error');
            });
          }
        }
      ]);
    var aiBtn = $('#bmAiDesc');
    if (aiBtn) aiBtn.addEventListener('click', function () {
      var title = $('#bmTitle').value.trim();
      var url = $('#bmUrl').value.trim();
      if (!title && !url) { toast('先填标题或 URL', 'error'); return; }
      aiBtn.disabled = true;
      aiBtn.textContent = '生成中…';
      api('/api/ai-description', { method: 'POST', body: { title: title, url: url } })
        .then(function (data) {
          $('#bmDesc').value = data.description || '';
          toast('描述已生成', 'ok');
        })
        .catch(function (err) { toast(err.message, 'error'); })
        .finally(function () {
          aiBtn.disabled = false;
          aiBtn.textContent = '✨ AI 生成';
        });
    });
  }

  /* ---------- 分类管理（树形） ---------- */
  function childrenOf(parentId) {
    return sortBySort(state.categories.filter(function (c) {
      return String(c.parent_id || '') === String(parentId || '');
    }));
  }
  function descendantIds(id) {
    var out = [];
    (function walk(pid) {
      childrenOf(pid).forEach(function (c) { out.push(String(c.id)); walk(c.id); });
    })(id);
    return out;
  }

  function renderCategories() {
    var rows = [];
    (function walk(parentId, depth) {
      var siblings = childrenOf(parentId);
      siblings.forEach(function (c, idx) {
        var count = (c.count != null ? Number(c.count) : bookmarkCountOf(c.id));
        rows.push(
          '<div class="list-row" data-id="' + esc(c.id) + '">' +
            '<span class="tree-indent" style="width:' + (depth * 26) + 'px"></span>' +
            (depth ? '<span class="tree-branch">└</span>' : '') +
            '<span class="row-icon">' + (c.is_private ? '🔒' : '🗂️') + '</span>' +
            '<div class="row-main">' +
              '<div class="row-title">' + esc(c.name) +
                '<span class="badge badge--count">' + count + ' 个书签</span>' +
                (c.is_private ? '<span class="badge badge--private">私密</span>' : '') +
              '</div>' +
              '<div class="row-sub">' + (depth ? '父级：' + esc(categoryName(c.parent_id)) : '顶级分类') + '</div>' +
            '</div>' +
            '<div class="row-actions">' +
              '<button type="button" class="icon-btn" data-act="up" title="上移"' + (idx === 0 ? ' disabled' : '') + '>↑</button>' +
              '<button type="button" class="icon-btn" data-act="down" title="下移"' + (idx === siblings.length - 1 ? ' disabled' : '') + '>↓</button>' +
              '<button type="button" class="icon-btn" data-act="add-child" title="新增子分类">＋</button>' +
              '<button type="button" class="icon-btn" data-act="edit" title="编辑">✎</button>' +
              '<button type="button" class="icon-btn icon-btn--danger" data-act="delete" title="删除">🗑</button>' +
            '</div></div>'
        );
        walk(c.id, depth + 1);
      });
    })('', 0);
    $('#categoryList').innerHTML = rows.join('');
    $('#categoryEmpty').hidden = rows.length > 0;
  }

  $('#addCategoryBtn').addEventListener('click', function () { openCategoryForm(null, ''); });

  $('#categoryList').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    var row = e.target.closest('.list-row');
    var c = categoryById(row.dataset.id);
    if (!c) return;
    var act = btn.dataset.act;
    if (act === 'edit') openCategoryForm(c, c.parent_id || '');
    else if (act === 'add-child') openCategoryForm(null, c.id);
    else if (act === 'delete') {
      var kids = descendantIds(c.id).length;
      var count = bookmarkCountOf(c.id);
      var warn = '确定删除分类「' + c.name + '」吗？' +
        (kids ? '其下还有 ' + kids + ' 个子分类。' : '') +
        (count ? '该分类下有 ' + count + ' 个书签。' : '') + '此操作不可撤销。';
      confirmModal('删除分类', warn, '删除', function () {
        api('/api/categories/' + encodeURIComponent(c.id), { method: 'DELETE' }).then(function () {
          closeModal();
          toast('分类已删除', 'ok');
          return loadAll();
        }).catch(function (err) { toast('删除失败：' + err.message, 'error'); closeModal(); });
      });
    } else if (act === 'up' || act === 'down') {
      moveInGroup(childrenOf(c.parent_id || ''), c, act === 'up' ? -1 : 1, '/api/categories', renderCategories);
    }
  });

  function openCategoryForm(c, presetParentId) {
    var isEdit = !!c;
    var exclude = isEdit ? [String(c.id)].concat(descendantIds(c.id)) : [];
    openModal(isEdit ? '编辑分类' : '新增分类',
      '<label class="field"><span>分类名称 *</span><input id="catName" type="text" value="' + esc(c ? c.name : '') + '" placeholder="如：工作"></label>' +
      '<label class="field"><span>父级分类</span><select id="catParent">' +
        '<option value="">（顶级分类）</option>' +
        categoryOptionsHtml(presetParentId, exclude) +
      '</select></label>' +
      '<label class="check-row"><input type="checkbox" id="catPrivate"' + (c && c.is_private ? ' checked' : '') + '>' +
        '<span>私密分类<small>仅登录后可见，访客看不到该分类及其书签。</small></span></label>',
      [
        { label: '取消', onClick: closeModal },
        {
          label: isEdit ? '保存' : '添加', kind: 'primary',
          onClick: function (btn) {
            var name = $('#catName').value.trim();
            if (!name) { toast('分类名称不能为空', 'error'); return; }
            var parentRaw = $('#catParent').value;
            var parentId = parentRaw === '' ? null
              : (isNaN(Number(parentRaw)) ? parentRaw : Number(parentRaw));
            var siblings = childrenOf(parentRaw);
            var sameParent = isEdit && String(c.parent_id || '') === String(parentRaw);
            var body = {
              name: name,
              parent_id: parentId,
              is_private: $('#catPrivate').checked ? 1 : 0,
              sort: sameParent ? (Number(c.sort) || 0)
                : (siblings.length ? Math.max.apply(null, siblings.map(function (x) { return Number(x.sort) || 0; })) + 10 : 0)
            };
            btn.disabled = true;
            var req = isEdit
              ? api('/api/categories/' + encodeURIComponent(c.id), { method: 'PUT', body: body })
              : api('/api/categories', { method: 'POST', body: body });
            req.then(function () {
              closeModal();
              toast(isEdit ? '分类已保存' : '分类已添加', 'ok');
              return loadAll();
            }).catch(function (err) {
              btn.disabled = false;
              toast('保存失败：' + err.message, 'error');
            });
          }
        }
      ]);
  }

  /* ---------- 站点设置表单 ---------- */
  function isDirty() {
    if (Object.keys(DEFAULT_SETTINGS).some(function (k) {
      return String(state.draft[k]) !== String(state.settings[k]);
    })) return true;
    return JSON.stringify(state.draftMobile || {}) !==
      JSON.stringify(parseMobileOverrides(state.settings.mobile_overrides));
  }
  function updateDirtyUI() {
    var dirty = isDirty();
    $('#saveSettingsBtn').disabled = !dirty;
    $('#settingsDirtyText').hidden = !dirty;
    $('#navSettingsDirty').hidden = !dirty;
  }

  function fieldControlHtml(f, value) {
    var key = esc(f.key);
    if (f.type === 'switch') {
      return '<label class="switch"><input type="checkbox" data-setting="' + key + '"' +
        (value ? ' checked' : '') + '><span class="switch-track"></span></label>';
    }
    if (f.type === 'range' || f.type === 'blurMobile') {
      var follow = f.type === 'blurMobile' && (value === '' || value == null);
      var num = follow ? (Number(state.draft.blur) || 0) : (Number(value) || 0);
      return '<div class="range-row">' +
        '<input type="range" data-setting="' + key + '" min="' + f.min + '" max="' + f.max +
          '" step="' + (f.step || 1) + '" value="' + num + '"' + (follow ? ' disabled' : '') + '>' +
        '<span class="range-value"><input type="number" data-setting-number="' + key + '" min="' + f.min +
          '" max="' + f.max + '" step="' + (f.step || 1) + '" value="' + num + '"' + (follow ? ' disabled' : '') +
          '>' + esc(f.unit || '') + '</span></div>' +
        (f.type === 'blurMobile'
          ? '<label class="check-row" style="padding:4px 0 0"><input type="checkbox" data-blur-follow' +
            (follow ? ' checked' : '') + '><span>跟随桌面虚化</span></label>'
          : '');
    }
    if (f.type === 'select') {
      var disabled = key === 'category_flow' && effectiveDraft().category_position === 'left';
      var opts = disabled ? [['vertical', '单列竖滚']] : f.options;
      return '<select data-setting="' + key + '"' + (disabled ? ' disabled title="左侧竖排固定单列竖滚"' : '') + '>' + opts.map(function (o) {
        return '<option value="' + esc(o[0]) + '"' +
          (String(value) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
      }).join('') + '</select>';
    }
    if (f.type === 'font') {
      return '<div class="font-grid">' + Shared.FONTS.filter(function (font) { return key !== 'global_font' || font[0] !== ''; }).map(function (font) {
        Shared.loadFont(font[0]);
        return '<button type="button" class="font-option' +
          (String(value || (key === 'global_font' ? 'zenmaru' : '')) === font[0] ? ' is-active' : '') +
          '" data-font-pick="' + esc(font[0]) + '" data-font-key="' + esc(key) + '" style="font-family:' +
          esc(font[2] || 'inherit') + '">' + esc(font[1]) + '</button>';
      }).join('') + '</div>';
    }
    if (f.type === 'color') {
      var colorVal = /^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : '#4f6df5';
      return '<div class="color-row">' +
        '<input type="color" data-setting-color="' + key + '" value="' + esc(colorVal) + '">' +
        '<input type="text" data-setting="' + key + '" value="' + esc(value || '') + '" placeholder="留空跟随">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-color-clear="' + key + '">跟随</button></div>';
    }
    if (f.type === 'textarea') {
      return '<textarea data-setting="' + key + '" placeholder="' + esc(f.placeholder || '') + '">' +
        esc(value || '') + '</textarea>';
    }
    if (f.type === 'token') {
      return '<div class="token-row">' +
        '<input type="password" data-setting="' + key + '" value="' + esc(value || '') +
          '" placeholder="留空禁用" autocomplete="off" spellcheck="false">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-token-toggle title="显示 / 隐藏">👁</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-token-generate>生成</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-token-copy>复制</button></div>';
    }
    return '<input type="text" data-setting="' + key + '" value="' + esc(value == null ? '' : value) +
      '" placeholder="' + esc(f.placeholder || '') + '" spellcheck="false">';
  }

  var openGroups = {};
  var GLOBAL_KEYS = { global_font:1, site_name:1, site_description:1, logo_url:1, github_url:1, api_token:1, allow_submit:1 };
  function parseMobileOverrides(v) {
    if (!v) return {};
    if (typeof v === 'object') return Object.assign({}, v);
    try { return JSON.parse(v) || {}; } catch (e) { return {}; }
  }
  function effectiveDraft() {
    return state.editMode === 'mobile'
      ? Object.assign({}, state.draft, state.draftMobile)
      : state.draft;
  }
  function buildSettingsForm() {
    $('#settingsForm').innerHTML =
      '<div class="edit-mode-switch">' +
      '<button type="button" data-edit-mode="desktop" class="' + (state.editMode === 'desktop' ? 'is-active' : '') + '">🖥 桌面端设置</button>' +
      '<button type="button" data-edit-mode="mobile" class="' + (state.editMode === 'mobile' ? 'is-active' : '') + '">📱 手机端设置</button>' +
      '<span class="edit-mode-hint">' + (state.editMode === 'mobile' ? '正在改手机端，预览为手机；桌面端不受影响。' : '正在改桌面端，预览为桌面；手机端不受影响。') + '</span></div>' +
      SETTINGS_GROUPS.filter(function (g) { return !(state.editMode === 'mobile' && g.global); }).map(function (group) {
      var open = !!openGroups[group.title];
      return '<div class="settings-group' + (open ? ' is-open' : '') + '">' +
        '<button type="button" class="settings-group-head" data-group-toggle="' + esc(group.title) + '">' +
        '<h3>' + esc(group.title) + '</h3><span class="settings-caret"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span></button>' +
        '<div class="settings-group-body"' + (open ? '' : ' hidden') + '>' +
        (group.hint ? '<p class="group-hint">' + esc(group.hint) + '</p>' : '') +
        group.fields.filter(function (f) { return !f.only || f.only === state.editMode; }).map(function (f) {
          var wide = (f.type === 'text' || f.type === 'textarea' || f.type === 'token' || f.type === 'color' || f.type === 'font')
            ? ' setting-control--wide' : '';
          var sw = f.type === 'switch' ? ' setting-control--switch' : '';
          return '<div class="setting-row">' +
            '<div class="setting-meta"><div class="setting-label">' + esc(f.label) + '</div>' +
            (f.help ? '<div class="setting-help">' + esc(f.help) + '</div>' : '') + '</div>' +
            '<div class="setting-control' + wide + sw + '">' +
              fieldControlHtml(f, effectiveDraft()[f.key]) + '</div></div>';
        }).join('') + '</div></div>';
    }).join('');
  }

  function setDraft(key, value) {
    if (state.editMode === 'mobile' && !GLOBAL_KEYS[key]) state.draftMobile[key] = value;
    else state.draft[key] = value;
    updateDirtyUI();
    renderPreview();
    if (key === 'card_animation') replayPreviewAnimation();
    if (key === 'category_position') buildSettingsForm();
  }

  /* 设置表单事件（委托，表单重建后仍有效） */
  $('#settingsForm').addEventListener('input', function (e) {
    var el = e.target;
    if (el.dataset.settingColor) {
      var textInput = $('[data-setting="' + el.dataset.settingColor + '"]', $('#settingsForm'));
      if (textInput) textInput.value = el.value;
      setDraft(el.dataset.settingColor, el.value);
      return;
    }
    if (el.dataset.settingNumber) {
      var range = $('[data-setting="' + el.dataset.settingNumber + '"]', $('#settingsForm'));
      var num = Number(el.value);
      if (range && !isNaN(num)) range.value = num;
      if (!isNaN(num)) setDraft(el.dataset.settingNumber, num);
      return;
    }
    var key = el.dataset.setting;
    if (!key) return;
    if (el.type === 'checkbox') { setDraft(key, el.checked); return; }
    if (el.type === 'range') {
      var numInput = $('[data-setting-number="' + key + '"]', $('#settingsForm'));
      if (numInput) numInput.value = el.value;
      setDraft(key, Number(el.value));
      return;
    }
    /* 文本 / 下拉 / 颜色文本：数字型默认值保持数字 */
    var value = el.value;
    if (typeof DEFAULT_SETTINGS[key] === 'number' && value !== '' && !isNaN(Number(value))) {
      value = Number(value);
    }
    setDraft(key, value);
  });

  $('#settingsForm').addEventListener('change', function (e) {
    var el = e.target;
    /* 下拉框在个别浏览器不触发 input，用 change 兜底 */
    if (el.tagName === 'SELECT' && el.dataset.setting) {
      setDraft(el.dataset.setting, el.value);
      return;
    }
    if (el.hasAttribute('data-blur-follow')) {
      var range = $('[data-setting="blur_mobile"]', $('#settingsForm'));
      var numInput = $('[data-setting-number="blur_mobile"]', $('#settingsForm'));
      if (el.checked) {
        if (range) range.disabled = true;
        if (numInput) numInput.disabled = true;
        setDraft('blur_mobile', '');
      } else {
        var v = Number(state.draft.blur) || 0;
        if (range) { range.disabled = false; range.value = v; }
        if (numInput) { numInput.disabled = false; numInput.value = v; }
        setDraft('blur_mobile', v);
      }
    }
  });

  $('#settingsForm').addEventListener('click', function (e) {
    var modeBtn = e.target.closest('[data-edit-mode]');
    if (modeBtn) {
      state.editMode = modeBtn.dataset.editMode;
      /* 分组显示方式双端独立：手机端首次进入时固化当前值，之后桌面改动不影响手机 */
      if (state.editMode === 'mobile') {
        ['category_position', 'category_flow', 'show_category_count'].forEach(function (k) {
          if (!(k in state.draftMobile)) state.draftMobile[k] = state.draft[k];
        });
        updateDirtyUI();
      }
      buildSettingsForm();
      renderPreview();
      return;
    }
    var groupHead = e.target.closest('[data-group-toggle]');
    if (groupHead) {
      var title = groupHead.dataset.groupToggle;
      openGroups[title] = !openGroups[title];
      buildSettingsForm();
      return;
    }
    var fontBtn = e.target.closest('[data-font-pick]');
    if (fontBtn) {
      setDraft(fontBtn.dataset.fontKey || 'hitokoto_font', fontBtn.dataset.fontPick);
      buildSettingsForm();
      return;
    }
    var clearBtn = e.target.closest('[data-color-clear]');
    if (clearBtn) {
      var key = clearBtn.dataset.colorClear;
      var input = $('[data-setting="' + key + '"]', $('#settingsForm'));
      if (input) input.value = '';
      setDraft(key, '');
      return;
    }
    if (e.target.closest('[data-token-toggle]')) {
      var tokenInput = $('[data-setting="api_token"]', $('#settingsForm'));
      if (tokenInput) tokenInput.type = tokenInput.type === 'password' ? 'text' : 'password';
      return;
    }
    if (e.target.closest('[data-token-generate]')) {
      var bytes = new Uint8Array(24);
      (window.crypto || {}).getRandomValues
        ? window.crypto.getRandomValues(bytes)
        : bytes.forEach(function (_, i) { bytes[i] = Math.floor(Math.random() * 256); });
      var token = Array.prototype.map.call(bytes, function (b) {
        return ('0' + b.toString(16)).slice(-2);
      }).join('');
      var ti = $('[data-setting="api_token"]', $('#settingsForm'));
      if (ti) { ti.value = token; ti.type = 'text'; }
      setDraft('api_token', token);
      toast('已生成新 Token，保存设置后生效');
      return;
    }
    if (e.target.closest('[data-token-copy]')) {
      var value = String(state.draft.api_token || '');
      if (!value) { toast('Token 为空，先生成或填写', 'error'); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(
          function () { toast('Token 已复制', 'ok'); },
          function () { toast('复制失败，请手动选中复制', 'error'); }
        );
      } else {
        var ti2 = $('[data-setting="api_token"]', $('#settingsForm'));
        if (ti2) { ti2.type = 'text'; ti2.select(); document.execCommand('copy'); toast('Token 已复制', 'ok'); }
      }
    }
  });

  $('#saveSettingsBtn').addEventListener('click', function () {
    var btn = this;
    btn.disabled = true;
    api('/api/settings', { method: 'PUT', body: { settings: Object.assign({}, state.draft, { mobile_overrides: JSON.stringify(state.draftMobile) }) } }).then(function (res) {
      var s = res && res.settings && typeof res.settings === 'object' ? res.settings : null;
      state.settings = s
        ? normalizeSettings(s)
        : Object.assign({}, state.draft);
      state.draft = Object.assign({}, state.settings);
      buildSettingsForm();
      renderPreview();
      renderNavCounts();
      renderPendingHint();
      updateDirtyUI();
      toast('设置已保存', 'ok');
    }).catch(function (err) {
      btn.disabled = false;
      toast('保存失败：' + err.message, 'error');
    });
  });

  $('#resetSettingsBtn').addEventListener('click', function () {
    confirmModal('恢复默认值', '把全部设置恢复为默认值？恢复后仍需点「保存设置」才会生效，API Token 也会被清空。', '恢复默认', function () {
      closeModal();
      state.draft = Object.assign({}, DEFAULT_SETTINGS);
      state.draftMobile = {};
      buildSettingsForm();
      renderPreview();
      updateDirtyUI();
      toast('已恢复为默认值，记得保存');
    });
  });

  /* ---------- 实时预览（真实首页 iframe） ---------- */
  var previewIframe = null;
  var previewReady = false;
  function sendPreview() {
    if (!previewIframe || !previewReady || !previewIframe.contentWindow) return;
    var counts = {};
    state.bookmarks.forEach(function (b) { counts[b.category_id] = (counts[b.category_id] || 0) + 1; });
    previewIframe.contentWindow.postMessage({
      type: 'baja-preview',
      settings: effectiveDraft(),
      categories: state.categories.map(function (c) {
        return Object.assign({}, c, { count: counts[c.id] || 0 });
      }),
      bookmarks: state.bookmarks
    }, '*');
  }
  window.addEventListener('message', function (e) {
    if (e.data && e.data.type === 'baja-preview-ready') {
      previewReady = true;
      sendPreview();
    }
  });

  function renderPreview() {
    var frame = $('#previewFrame');
    if (!frame) return;
    var mobile = state.editMode === 'mobile';
    frame.className = 'preview-frame preview-frame--' + (mobile ? 'mobile' : 'desktop');
    if (!previewIframe) {
      previewIframe = document.createElement('iframe');
      previewIframe.className = 'preview-iframe';
      previewIframe.src = '/?preview=1';
      previewIframe.title = '首页预览';
      frame.innerHTML = '';
      frame.appendChild(previewIframe);
    }
    sendPreview();
  }

  function replayPreviewAnimation() {
    if (previewIframe && previewIframe.contentWindow) {
      previewIframe.contentWindow.postMessage({ type: 'baja-preview-replay' }, '*');
    }
  }

  $('#replayAnimBtn').addEventListener('click', replayPreviewAnimation);


  $('#screensaverPreviewBtn').addEventListener('click', function () {
    if (previewIframe && previewIframe.contentWindow) {
      previewIframe.contentWindow.postMessage({ type: 'baja-preview-screensaver' }, '*');
    }
  });

  $('#announcePreviewBtn').addEventListener('click', function () {
    if (previewIframe && previewIframe.contentWindow) {
      previewIframe.contentWindow.postMessage({ type: 'baja-preview-announce' }, '*');
    }
  });

  /* ---------- 导入导出 ---------- */
  $('#exportBtn').addEventListener('click', function () {
    var btn = this;
    var includePrivate = $('#exportPrivate').checked;
    btn.disabled = true;
    api('/api/export' + (includePrivate ? '?private=1' : '')).then(function (data) {
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      var stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = 'baja-tab-export-' + stamp + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      toast('导出成功' + (includePrivate ? '（含私密）' : '（不含私密）'), 'ok');
    }).catch(function (err) {
      toast('导出失败：' + err.message, 'error');
    }).then(function () { btn.disabled = false; });
  });

  function summarizeImport(data) {
    if (!data || typeof data !== 'object') return null;
    var cats = data.categories || [];
    var marks = data.bookmarks || [];
    if (!Array.isArray(cats) && !Array.isArray(marks)) return null;
    var format = '本站格式';
    return {
      format: format,
      categories: Array.isArray(cats) ? cats.length : 0,
      bookmarks: Array.isArray(marks) ? marks.length : 0,
      hasSettings: !!(data.settings && typeof data.settings === 'object')
    };
  }


  /* Chrome / Edge 书签导出是 Netscape HTML 格式（收藏夹管理器 → 导出收藏夹），
     文件夹为 <H3>+<DL> 嵌套，书签为 <A HREF>。解析成本站格式再走 /api/import。 */
  function parseNetscapeBookmarks(html) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var categories = [];
    var bookmarks = [];
    var nextId = 1;
    function walkDl(dl, parentId) {
      if (!dl) return;
      var children = dl.children;
      for (var i = 0; i < children.length; i++) {
        var dt = children[i];
        if (!dt || dt.tagName !== 'DT') continue;
        var h3 = null, a = null, subDl = null;
        for (var j = 0; j < dt.children.length; j++) {
          var el = dt.children[j];
          if (el.tagName === 'H3') h3 = el;
          else if (el.tagName === 'A') a = el;
          else if (el.tagName === 'DL') subDl = el;
        }
        if (h3) {
          var id = nextId++;
          categories.push({
            id: id,
            name: (h3.textContent || '').trim() || '未命名文件夹',
            parent_id: parentId,
            sort: categories.length + 1,
            is_private: 0
          });
          walkDl(subDl, id);
        } else if (a) {
          var href = a.getAttribute('href') || '';
          if (!/^https?:\/\//i.test(href)) continue; // 跳过 javascript:/place: 等
          bookmarks.push({
            category_id: parentId,
            title: (a.textContent || '').trim() || href,
            url: href,
            description: '',
            icon: '',
            sort: bookmarks.length + 1,
            is_private: 0
          });
        }
      }
    }
    walkDl(doc.querySelector('dl'), 0);
    if (!bookmarks.length && !categories.length) return null;
    return { categories: categories, bookmarks: bookmarks };
  }

  /* Chrome / Edge 的 Bookmarks 文件（JSON，roots.bookmark_bar/other/synced 树） */
  function parseChromeBookmarksJson(data) {
    if (!data || typeof data !== 'object' || !data.roots) return null;
    var categories = [];
    var bookmarks = [];
    var nextId = 1;
    function walk(node, parentId) {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'folder') {
        var id = nextId++;
        categories.push({
          id: id, name: String(node.name || '未命名文件夹'),
          parent_id: parentId, sort: categories.length + 1, is_private: 0
        });
        (node.children || []).forEach(function (c) { walk(c, id); });
      } else if (node.type === 'url' && /^https?:\/\//i.test(node.url || '')) {
        bookmarks.push({
          category_id: parentId, title: String(node.name || node.url),
          url: node.url, description: '', icon: '',
          sort: bookmarks.length + 1, is_private: 0
        });
      }
    }
    ['bookmark_bar', 'other', 'synced'].forEach(function (k) {
      var root = data.roots[k];
      if (root && root.children) root.children.forEach(function (c) { walk(c, 0); });
    });
    if (!bookmarks.length && !categories.length) return null;
    return { categories: categories, bookmarks: bookmarks };
  }

  function handleImportFile(file) {
    if (!file) return;
    state.importFileName = file.name;
    $('#importFileText').textContent = '📄 ' + file.name;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var text = String(reader.result || '');
        var data = null;
        var browserFormat = false;
        if (/<!DOCTYPE NETSCAPE-Bookmark/i.test(text) || /<DL[\s>]/i.test(text)) {
          data = parseNetscapeBookmarks(text);
          browserFormat = !!data;
        }
        if (!data) {
          var parsed = JSON.parse(text);
          data = parseChromeBookmarksJson(parsed);
          browserFormat = !!data;
          if (!data) data = parsed;
        }
        var summary = summarizeImport(data);
        if (summary && browserFormat) summary.format = 'Chrome / Edge 书签';
        if (!summary) throw new Error('未识别到分类 / 书签数据');
        state.importData = data;
        var el = $('#importSummary');
        el.hidden = false;
        el.textContent = '已解析（' + summary.format + '）：' + summary.categories +
          ' 个分类、' + summary.bookmarks + ' 个书签' +
          (summary.hasSettings ? '，含站点设置' : '') + '。';
        $('#importBtn').disabled = false;
      } catch (err) {
        state.importData = null;
        $('#importBtn').disabled = true;
        var el2 = $('#importSummary');
        el2.hidden = false;
        el2.textContent = '文件解析失败：' + err.message;
        toast('导入文件解析失败', 'error');
      }
    };
    reader.onerror = function () { toast('文件读取失败', 'error'); };
    reader.readAsText(file);
  }

  $('#importFile').addEventListener('change', function () {
    handleImportFile(this.files && this.files[0]);
  });
  var picker = $('#importFilePicker');
  ['dragover', 'dragenter'].forEach(function (ev) {
    picker.addEventListener(ev, function (e) { e.preventDefault(); picker.classList.add('is-drag'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    picker.addEventListener(ev, function (e) { e.preventDefault(); picker.classList.remove('is-drag'); });
  });
  picker.addEventListener('drop', function (e) {
    var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    handleImportFile(file);
  });

  $('#importBtn').addEventListener('click', function () {
    if (!state.importData) return;
    var mode = ($('input[name="importMode"]:checked') || {}).value || 'merge';
    var doImport = function () {
      var btn = $('#importBtn');
      btn.disabled = true;
      api('/api/import', { method: 'POST', body: { data: state.importData, mode: mode } })
        .then(function (res) {
          var extra = '';
          if (res && (res.categories != null || res.bookmarks != null)) {
            extra = '（分类 ' + (res.categories || 0) + '、书签 ' + (res.bookmarks || 0) + '）';
          }
          toast('导入成功' + extra, 'ok');
          state.importData = null;
          $('#importFile').value = '';
          $('#importFileText').textContent = '📂 选择导入文件…';
          $('#importSummary').hidden = true;
          return loadAll();
        })
        .catch(function (err) {
          btn.disabled = false;
          toast('导入失败：' + err.message, 'error');
        });
    };
    if (mode === 'replace') {
      confirmModal('覆盖导入',
        '覆盖导入会清空现有分类与书签，再导入「' + state.importFileName + '」，不可撤销。确定继续吗？',
        '覆盖导入', function () { closeModal(); doImport(); });
    } else {
      doImport();
    }
  });

  /* ---------- 待审投稿 ---------- */
  function renderPendingHint() {
    $('#pendingHint').textContent = state.settings.allow_submit
      ? '访客投稿已开启；通过后投稿会成为正式书签。'
      : '访客投稿当前未开启（可在「站点设置 → 投稿与扩展」打开）；已有投稿仍可在此审核。';
  }

  function loadPending(silent) {
    var pendingReq = api('/api/pending').then(function (data) {
      state.pending = normalizeList(data, 'pending');
      renderPending();
      renderNavCounts();
    }).catch(function (err) {
      if (!silent) toast('待审列表加载失败：' + err.message, 'error');
    });
    var historyReq = api('/api/pending/history').then(function (data) {
      state.history = normalizeList(data, 'history');
      renderHistory();
    }).catch(function () { /* 旧版后端无此接口时静默 */ });
    return Promise.all([pendingReq, historyReq]);
  }

  function renderHistory() {
    var empty = $('#historyEmpty');
    if (!empty) return;
    empty.hidden = state.history.length > 0;
    $('#historyList').innerHTML = state.history.map(function (h) {
      var submitted = h.submitted_at ? String(h.submitted_at).replace('T', ' ').slice(0, 16) : '';
      var reviewed = h.reviewed_at ? String(h.reviewed_at).replace('T', ' ').slice(0, 16) : '';
      var statusBadge = h.status === 'approved'
        ? '<span class="badge">已通过</span>'
        : '<span class="badge">已拒绝</span>';
      return '<div class="list-row" data-history-id="' + esc(h.id) + '">' +
        iconHtml('', h.title) +
        '<div class="row-main">' +
          '<div class="row-title"><a href="' + esc(h.url) + '" target="_blank" rel="noopener noreferrer">' +
            esc(h.title || h.url) + '</a>' + statusBadge +
            (h.category_id ? '<span class="badge">' + esc(categoryName(h.category_id)) + '</span>' : '') +
          '</div>' +
          '<div class="row-sub">' + esc(h.url) +
            (h.description ? ' · ' + esc(h.description) : '') +
            (submitted ? ' · 投稿 ' + esc(submitted) : '') +
            (reviewed ? ' · 审核 ' + esc(reviewed) : '') + '</div>' +
        '</div>' +
        '<div class="row-actions">' +
          '<button type="button" class="btn btn-ghost btn-sm" data-history-del="1">删除记录</button>' +
        '</div></div>';
    }).join('');
  }

  function renderPending() {
    renderPendingHint();
    $('#pendingEmpty').hidden = state.pending.length > 0;
    $('#pendingList').innerHTML = state.pending.map(function (p) {
      var when = p.created_at ? String(p.created_at).replace('T', ' ').slice(0, 16) : '';
      return '<div class="list-row" data-id="' + esc(p.id) + '">' +
        iconHtml(p.icon, p.title) +
        '<div class="row-main">' +
          '<div class="row-title"><a href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer">' +
            esc(p.title || p.url) + '</a>' +
            (p.category_id ? '<span class="badge">' + esc(categoryName(p.category_id)) + '</span>' : '') +
          '</div>' +
          '<div class="row-sub">' + esc(p.url) +
            (p.description ? ' · ' + esc(p.description) : '') +
            (when ? ' · ' + esc(when) : '') + '</div>' +
        '</div>' +
        '<div class="row-actions">' +
          '<button type="button" class="btn btn-primary btn-sm" data-pending-act="approve">通过</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-pending-act="reject">拒绝</button>' +
        '</div></div>';
    }).join('');
  }

  $('#refreshPendingBtn').addEventListener('click', function () { loadPending(false); });

  $('#pendingList').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-pending-act]');
    if (!btn || btn.disabled) return;
    var row = e.target.closest('.list-row');
    var item = state.pending.filter(function (x) { return String(x.id) === row.dataset.id; })[0];
    if (!item) return;
    var act = btn.dataset.pendingAct;
    var run = function () {
      $$('[data-pending-act]', row).forEach(function (b) { b.disabled = true; });
      api('/api/pending/' + encodeURIComponent(item.id) + '/' + act, { method: 'POST', body: {} })
        .then(function () {
          state.pending = state.pending.filter(function (x) { return String(x.id) !== String(item.id); });
          renderPending();
          renderNavCounts();
          toast(act === 'approve' ? '投稿已通过，已加入书签' : '投稿已拒绝', 'ok');
          loadPending(true);
          if (act === 'approve') loadAll();
        })
        .catch(function (err) {
          $$('[data-pending-act]', row).forEach(function (b) { b.disabled = false; });
          toast('操作失败：' + err.message, 'error');
        });
    };
    if (act === 'reject') {
      confirmModal('拒绝投稿', '确定拒绝投稿「' + (item.title || item.url) + '」吗？', '拒绝', function () {
        closeModal(); run();
      });
    } else {
      run();
    }
  });

  var historyListEl = $('#historyList');
  if (historyListEl) {
    historyListEl.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-history-del]');
      if (!btn || btn.disabled) return;
      var row = e.target.closest('.list-row');
      var id = row && row.dataset.historyId;
      if (!id) return;
      btn.disabled = true;
      api('/api/pending/history/' + encodeURIComponent(id), { method: 'DELETE' })
        .then(function () {
          state.history = state.history.filter(function (x) { return String(x.id) !== String(id); });
          renderHistory();
          toast('记录已删除', 'ok');
        })
        .catch(function (err) {
          btn.disabled = false;
          toast('删除失败：' + err.message, 'error');
        });
    });
  }

  /* ---------- 启动 ---------- */
  boot();
})();
