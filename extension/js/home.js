/* V Tab（微书签管理） 首页逻辑：渲染 /api/public 数据，时钟、搜索、分类、卡片、一言屏保、公告、投稿。 */
(function () {
  'use strict';

  var Shared = window.BajaShared;
  var esc = Shared.esc;
  var safeHttpUrl = Shared.safeHttpUrl;
  var safeImageUrl = Shared.safeImageUrl;

  /* 扩展环境下后台地址跟随站点配置，普通站点走相对路径 */
  function adminHref() {
    try {
      var base = localStorage.getItem('baja_api_base') || '';
      if (base) return base.replace(/\/$/, '') + '/admin/';
    } catch (e) { /* ignore */ }
    return '/admin/';
  }

  var LS_ENGINE = 'baja_engine';
  var LS_CATEGORY = 'baja_category';
  var LS_THEME = 'baja_theme_override';
  var LS_ANNOUNCE = 'baja_announcement_dismissed';

  var ANIMATIONS = ['radial', 'slideUp', 'fadeIn', 'slideLeft', 'slideRight', 'converge', 'flip'];
  var LUNAR_DAYS = ['初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
    '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
    '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十'];

  var state = {
    settings: mergeSettings(null),
    rawSettings: null,
    categories: [],
    bookmarks: [],
    authed: false,
    needsSetup: false,
    selectedCategory: 'all',
    engineId: 'local',
    query: '',
    hitokotoText: '',
    hitokotoFrom: '',
    loaded: false
  };

  function $(id) { return document.getElementById(id); }
  var els = {
    brandLogo: $('brandLogo'), brandName: $('brandName'),
    githubBtn: $('githubBtn'), themeBtn: $('themeBtn'), submitBtn: $('submitBtn'),
    setupBanner: $('setupBanner'),
    clockBlock: $('clockBlock'), clockTime: $('clockTime'), clockDate: $('clockDate'),
    searchWrap: $('searchWrap'), searchBox: $('searchBox'),
    engineBtn: $('engineBtn'), engineIcon: $('engineIcon'), enginePanel: $('enginePanel'),
    searchInput: $('searchInput'), searchClear: $('searchClear'), searchGo: $('searchGo'),
    grid: $('grid'), emptyState: $('emptyState'), loadingState: $('loadingState'),
    scrollArea: $('scrollArea'),
    hitokotoBar: $('hitokotoBar'), hitokoto: $('hitokoto'),
    hitokotoText: $('hitokotoText'), hitokotoFrom: $('hitokotoFrom'),
    announceMask: $('announceMask'), announceSite: $('announceSite'), announceBody: $('announceBody'),
    announceOk: $('announceOk'), announceNever: $('announceNever'),
    submitMask: $('submitMask'), submitForm: $('submitForm'),
    submitCategory: $('submitCategory'), submitError: $('submitError'),
    submitCancel: $('submitCancel'), submitSend: $('submitSend'),
    screensaver: $('screensaver'), screensaverClock: $('screensaverClock'),
    screensaverDate: $('screensaverDate'), screensaverHitokoto: $('screensaverHitokoto'),
    screensaverFrom: $('screensaverFrom'),
    wallpaperPicture: $('wallpaperPicture'), wallpaperImg: $('wallpaperImg'),
    wallpaperMobileSource: $('wallpaperMobileSource'),
    toast: $('toast')
  };

  /* 分类导航节点只建一次，按 category_position 搬运到不同槽位 */
  var categoryNav = document.createElement('nav');
  categoryNav.className = 'category-nav';
  categoryNav.setAttribute('aria-label', '书签分类');
  var categoryList = document.createElement('div');
  categoryList.className = 'category-list';
  categoryNav.appendChild(categoryList);

  /* ---------------- 工具 ---------------- */

  function lsGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function lsSet(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (e) { /* 忽略隐私模式等异常 */ }
  }

  /* 按默认值类型做容错合并：后端可能把布尔/数字存成字符串 */
  function mergeSettings(incoming) {
    if (incoming && window.innerWidth <= 640 && incoming.mobile_overrides && !document.body.classList.contains('is-preview')) {
      var ov = incoming.mobile_overrides;
      if (typeof ov === 'string') { try { ov = JSON.parse(ov); } catch (e) { ov = null; } }
      if (ov && typeof ov === 'object') incoming = Object.assign({}, incoming, ov);
    }
    var out = {};
    var defaults = Shared.DEFAULT_SETTINGS;
    Object.keys(defaults).forEach(function (key) {
      var def = defaults[key];
      var val = incoming ? incoming[key] : undefined;
      if (val === undefined || val === null) { out[key] = def; return; }
      if (typeof def === 'boolean') {
        out[key] = val === true || val === 1 || val === '1' || val === 'true';
      } else if (typeof def === 'number') {
        var n = parseFloat(val);
        out[key] = isNaN(n) ? def : n;
      } else {
        out[key] = String(val);
      }
    });
    return out;
  }

  /* 保存后端原始设置，窄屏/宽屏切换时重新套用 mobile_overrides */
  function setSettingsFrom(raw) {
    state.rawSettings = raw || null;
    state.settings = mergeSettings(raw);
  }

  function clampNum(value, fallback, min, max) {
    var n = parseFloat(value);
    if (isNaN(n)) n = fallback;
    return Math.min(max, Math.max(min, n));
  }

  var toastTimer = null;
  function toast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.hidden = true; }, 2400);
  }

  function sortedBy(list) {
    return list.slice().sort(function (a, b) {
      var sa = Number(a.sort) || 0;
      var sb = Number(b.sort) || 0;
      if (sa !== sb) return sa - sb;
      return (Number(a.id) || 0) - (Number(b.id) || 0);
    });
  }

  function categoryById(id) {
    for (var i = 0; i < state.categories.length; i++) {
      if (String(state.categories[i].id) === String(id)) return state.categories[i];
    }
    return null;
  }

  function childrenOf(id) {
    return sortedBy(state.categories.filter(function (c) {
      return c.parent_id !== null && c.parent_id !== undefined && String(c.parent_id) === String(id);
    }));
  }

  /* 递归收集某分类下的全部后代分类（支持任意层级）。 */
  function descendantsOf(id) {
    var out = [];
    (function walk(parentId) {
      childrenOf(parentId).forEach(function (c) {
        out.push(c);
        walk(c.id);
      });
    })(id);
    return out;
  }

  function descendantIdSet(id) {
    var set = {};
    descendantsOf(id).forEach(function (c) { set[String(c.id)] = true; });
    return set;
  }

  function topCategories() {
    return sortedBy(state.categories.filter(function (c) {
      if (c.parent_id === null || c.parent_id === undefined || c.parent_id === '' || Number(c.parent_id) === 0) return true;
      return !categoryById(c.parent_id); /* 父分类不存在的孤儿分类按顶级展示 */
    }));
  }

  /* 分类计数按当前可见书签现算：父分类含全部后代分类 */
  function countFor(id) {
    if (id === 'all') return state.bookmarks.length;
    var childIds = descendantIdSet(id);
    return state.bookmarks.filter(function (b) {
      return String(b.category_id) === String(id) || childIds[String(b.category_id)];
    }).length;
  }

  /* ---------------- 主题 ---------------- */

  var darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  function applyTheme() {
    var override = lsGet(LS_THEME);
    var dark;
    if (override === 'dark' || override === 'light') {
      dark = override === 'dark';
    } else if (state.settings.dark_mode === 'dark') {
      dark = true;
    } else if (state.settings.dark_mode === 'light') {
      dark = false;
    } else {
      dark = darkQuery.matches;
    }
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }

  els.themeBtn.addEventListener('click', function () {
    var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    lsSet(LS_THEME, next);
    applyTheme();
    if (typeof applyWallpaperPrefs === 'function' && wpPrefs) applyWallpaperPrefs();
  });
  if (darkQuery.addEventListener) {
    darkQuery.addEventListener('change', function () {
      if (!lsGet(LS_THEME) && state.settings.dark_mode === 'auto') applyTheme();
    });
  }

  /* ---------------- 时钟 ---------------- */

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function dateLine(now) {
    var greg = '';
    try {
      var parts = new Intl.DateTimeFormat('zh-CN', {
        year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
      }).formatToParts(now);
      var map = {};
      parts.forEach(function (p) { map[p.type] = p.value; });
      var st = state.settings || {};
      greg = st.clock_show_date === false ? '' :
        (map.year || '') + '年' + (map.month || '') + (/月$/.test(map.month || '') ? '' : '月') + (map.day || '') + '日';
      if (st.clock_weekday !== false && map.weekday) greg += (greg ? ' ' : '') + map.weekday;
    } catch (e) {
      greg = now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日';
    }
    var lunar = '';
    try {
      var lparts = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
        month: 'long', day: 'numeric'
      }).formatToParts(now);
      var lmap = {};
      lparts.forEach(function (p) { lmap[p.type] = p.value; });
      var dayNum = parseInt(lmap.day, 10);
      var dayText = (dayNum >= 1 && dayNum <= 30) ? LUNAR_DAYS[dayNum - 1] : (lmap.day || '');
      if (lmap.month && (state.settings || {}).clock_lunar !== false) lunar = '农历' + lmap.month + dayText;
    } catch (e) { lunar = ''; }
    return [greg, lunar].filter(Boolean).join(' · ');
  }

  var lastDateText = '';
  var lastTimeText = '';
  /* 时钟字号按屏幕宽度自适应：太大自动缩到刚好放下，不溢出不换行 */
  function fitClock() {
    var el = els.clockTime;
    if (!el || !el.parentElement) return;
    el.style.fontSize = '';
    var avail = Math.min(el.parentElement.clientWidth, document.documentElement.clientWidth - 28);
    var w = el.scrollWidth;
    if (w > avail && w > 0) {
      var cur = parseFloat(getComputedStyle(el).fontSize) || 64;
      el.style.fontSize = Math.floor(cur * avail / w) + 'px';
    }
  }
  window.addEventListener('resize', fitClock);

  function tickClock() {
    var now = new Date();
    var showSec = (state.settings || {}).clock_seconds !== false;
    var time = pad2(now.getHours()) + ':' + pad2(now.getMinutes()) +
      (showSec ? ':' + pad2(now.getSeconds()) : '');
    if (time !== lastTimeText) {
      var prev = lastTimeText;
      lastTimeText = time;
      if ((state.settings || {}).clock_jump !== false && prev && prev.length === time.length) {
        els.clockTime.innerHTML = time.split('').map(function (ch, i) {
          if (prev[i] === ch) return '<span class="clock-digit">' + ch + '</span>';
          return '<span class="clock-digit is-rolling"><span class="clock-digit-track">' +
            '<span>' + prev[i] + '</span><span>' + ch + '</span></span></span>';
        }).join('');
      } else {
        els.clockTime.textContent = time;
      }
    }
    if (!els.screensaver.hidden) els.screensaverClock.textContent = time;
    var date = dateLine(now);
    lastDateText = date;
    els.clockDate.textContent = date;
    els.clockDate.hidden = !date;
    els.screensaverDate.textContent = pad2(now.getDate()) + ' / ' + now.getFullYear() + '.' + pad2(now.getMonth() + 1);
    els.screensaverDate.hidden = false;
  }

  /* ---------------- 设置应用 ---------------- */

  function applySettings() {
    var s = state.settings;
    var root = document.documentElement.style;

    root.setProperty('--clock-size', clampNum(s.clock_size, 64, 20, 160) + 'px');
    root.setProperty('--clock-opacity', String(clampNum(s.clock_opacity, 100, 5, 100) / 100));
    if (s.clock_color) root.setProperty('--clock-color', s.clock_color);
    else root.setProperty('--clock-color', 'var(--blue-2)'); /* 留空跟随主题色 */
    if (s.hitokoto_color) root.setProperty('--hitokoto-color', s.hitokoto_color);
    else root.setProperty('--hitokoto-color', 'var(--blue-2)');
    root.setProperty('--title-size', clampNum(s.title_size, 28, 14, 64) + 'px');
    var gfId = s.global_font || 'zenmaru';
    var gf = Shared.fontById ? Shared.fontById(gfId) : null;
    if (gf && gf[3]) Shared.loadFont(gfId);
    root.setProperty('--global-font', gf ? gf[2] : 'inherit');
    root.setProperty('--hitokoto-size', clampNum(s.hitokoto_size, 16, 10, 36) + 'px');
    var clockFont = Shared.loadFont(s.clock_font);
    if (clockFont[2]) root.setProperty('--clock-font', clockFont[2]);
    else root.removeProperty('--clock-font');
    root.setProperty('--clock-size-minimal',
      (Number(s.clock_size_minimal) > 0 ? Number(s.clock_size_minimal) : clampNum(s.clock_size, 64, 24, 160)) + 'px');
    lastTimeText = ''; lastDateText = ''; tickClock();
    fitClock();
    var hitokotoFont = Shared.loadFont(s.hitokoto_font);
    if (hitokotoFont[2]) root.setProperty('--hitokoto-font', hitokotoFont[2]);
    else root.removeProperty('--hitokoto-font');
    root.setProperty('--card-title-size', clampNum(s.card_title_size, 15, 10, 28) + 'px');
    root.setProperty('--card-desc-size', clampNum(s.card_desc_size, 13, 9, 24) + 'px');
    root.setProperty('--grid-cols', String(Math.round(clampNum(s.grid_cols, 5, 1, 10))));
    root.setProperty('--mobile-grid-cols', String(Math.round(clampNum(s.mobile_grid_cols, 2, 1, 4))));
    var blur = clampNum(s.blur, 0, 0, 60);
    var blurMobile = (s.blur_mobile === '' || s.blur_mobile === null || s.blur_mobile === undefined)
      ? blur : clampNum(s.blur_mobile, blur, 0, 60);
    root.setProperty('--blur', blur + 'px');
    root.setProperty('--blur-mobile', blurMobile + 'px');

    /* 标题与品牌 */
    var descFirstLine = (s.site_description || '').split('\n')[0].trim();
    document.title = descFirstLine
      ? s.site_name + ' · ' + (descFirstLine.length > 60 ? descFirstLine.slice(0, 60) + '…' : descFirstLine)
      : s.site_name;
    els.brandName.textContent = s.site_name;
    var logoSrc = safeImageUrl(s.logo_url);
    if (logoSrc) {
      els.brandLogo.src = logoSrc;
      els.brandLogo.alt = s.site_name;
      els.brandLogo.hidden = false;
      els.brandName.hidden = true;
    } else {
      els.brandLogo.hidden = true;
      els.brandLogo.removeAttribute('src');
      els.brandName.hidden = false;
    }

    var githubUrl = safeHttpUrl(s.github_url);
    if (githubUrl) {
      els.githubBtn.href = githubUrl;
      els.githubBtn.hidden = false;
    } else {
      els.githubBtn.hidden = true;
    }
    els.submitBtn.hidden = !s.allow_submit;

    /* 时钟显隐与样式 */
    els.clockBlock.hidden = !s.show_clock;
    els.clockBlock.classList.toggle('is-bold', !!s.clock_bold);
    els.clockBlock.classList.toggle('has-shadow', !!s.clock_shadow);
    els.screensaver.classList.toggle('is-bold', !!s.screensaver_bold);
    els.screensaver.classList.toggle('has-shadow', !!s.screensaver_shadow);
    if (state.hitokotoText) { els.hitokotoText.textContent = s.hitokoto_brackets ? '「 ' + state.hitokotoText + ' 」' : state.hitokotoText; els.screensaverHitokoto.textContent = els.hitokotoText.textContent; }

    els.searchWrap.hidden = !s.search_enabled;

    /* 壁纸：电脑 / 手机 picture 分设 */
    var wallpaperUrl = safeImageUrl(s.wallpaper);
    var wallpaperMobileUrl = safeImageUrl(s.wallpaper_mobile);
    if (wallpaperUrl || wallpaperMobileUrl) {
      els.wallpaperImg.src = wallpaperUrl || wallpaperMobileUrl;
      if (wallpaperMobileUrl) els.wallpaperMobileSource.srcset = wallpaperMobileUrl;
      else els.wallpaperMobileSource.removeAttribute('srcset');
      els.wallpaperPicture.hidden = false;
    } else {
      els.wallpaperPicture.hidden = true;
      els.wallpaperImg.removeAttribute('src');
    }

    /* 分类位置与流向 */
    var position = s.category_position === 'left' ? 'left' : 'below_search';
    var slotId = position === 'left' ? 'catSlotLeft' : 'catSlotBelow';
    $(slotId).appendChild(categoryNav);
    categoryNav.classList.toggle('flow-multi', s.category_flow === 'multi');
    categoryNav.classList.toggle('flow-single', s.category_flow !== 'multi');
    categoryNav.dataset.position = position;
    document.body.classList.toggle('cat-left', position === 'left');

    applyTheme();
    if (typeof applyWallpaperPrefs === 'function' && wpPrefs) applyWallpaperPrefs();
  }

  els.brandLogo.addEventListener('error', function () {
    /* Logo 加载失败回退站名文字 */
    els.brandLogo.hidden = true;
    els.brandName.hidden = false;
  });
  els.wallpaperImg.addEventListener('error', function () {
    els.wallpaperPicture.hidden = true;
  });

  /* ---------------- 分类 ---------------- */

  var lockSvg = '<svg class="capsule-lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  var caretSvg = '<svg class="capsule-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

  function countBadge(id) {
    if (!state.settings.show_category_count) return '';
    return '<span class="capsule-count">' + countFor(id) + '</span>';
  }

  function subItemsHtml(parentId, depth) {
    var html = '';
    childrenOf(parentId).forEach(function (child) {
      var indent = depth > 0 ? new Array(depth + 1).join('　') : '';
      html += '<button type="button" class="sub-item" data-cat="' + esc(child.id) + '">'
        + '<span>' + (child.is_private ? lockSvg + ' ' : '') + esc(indent + child.name) + '</span>'
        + countBadge(child.id) + '</button>';
      html += subItemsHtml(child.id, depth + 1);
    });
    return html;
  }

  function renderCategories() {
    /* 清理上次被移到 body 的下拉菜单，避免重绘后残留旧节点 */
    document.querySelectorAll('body > .sub-menu').forEach(function (menu) { menu.remove(); });
    var html = '';
    html += '<div class="category-item">'
      + '<button type="button" class="capsule" data-cat="all">全部' + countBadge('all') + '</button>'
      + '</div>';
    topCategories().forEach(function (cat) {
      var children = descendantsOf(cat.id);
      html += '<div class="category-item" data-item="' + esc(cat.id) + '">'
        + '<button type="button" class="capsule" data-cat="' + esc(cat.id) + '">'
        + (cat.is_private ? lockSvg : '')
        + '<span>' + esc(cat.name) + '</span>'
        + countBadge(cat.id)
        + (children.length ? caretSvg : '')
        + '</button>';
      if (children.length) {
        html += '<div class="sub-menu" hidden data-menu="' + esc(cat.id) + '">'
          + '<button type="button" class="sub-item" data-cat="' + esc(cat.id) + '">'
          + '<span>' + esc(cat.name) + ' · 全部</span>' + countBadge(cat.id) + '</button>'
          + subItemsHtml(cat.id, 0)
          + '</div>';
      }
      html += '</div>';
    });
    categoryList.innerHTML = html;
    updateCategoryActive();
  }

  function topAncestorId(cat) {
    var current = cat;
    var guard = 0;
    while (current && current.parent_id && guard < 50) {
      var parent = categoryById(current.parent_id);
      if (!parent) break;
      current = parent;
      guard += 1;
    }
    return current ? String(current.id) : '';
  }

  function updateCategoryActive() {
    var selected = String(state.selectedCategory);
    var selectedCat = selected === 'all' ? null : categoryById(selected);
    var rootId = selectedCat ? topAncestorId(selectedCat) : null;
    categoryList.querySelectorAll('.capsule').forEach(function (btn) {
      var id = btn.getAttribute('data-cat');
      btn.classList.toggle('is-active', id === selected || id === rootId);
    });
    document.querySelectorAll('.sub-item').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-cat') === selected);
    });
  }

  function closeSubMenus(except) {
    document.querySelectorAll('.sub-menu').forEach(function (menu) {
      if (menu !== except) menu.hidden = true;
    });
    categoryList.querySelectorAll('.category-item.open').forEach(function (item) {
      if (!except || item.getAttribute('data-item') !== except.getAttribute('data-menu')) {
        item.classList.remove('open');
      }
    });
  }

  /* 下拉为 fixed 定位，按胶囊位置摆放并钳制在视口内 */
  function placeSubMenu(menu, anchorBtn) {
    /* 面板 backdrop-filter 会让 fixed 相对面板定位，先把菜单移到 body */
    if (menu.parentNode !== document.body) document.body.appendChild(menu);
    var rect = anchorBtn.getBoundingClientRect();
    menu.hidden = false;
    var menuWidth = menu.offsetWidth;
    var left;
    var top;
    if (categoryNav.dataset.position === 'left') {
      left = rect.right + 10;
      top = rect.top;
    } else {
      left = rect.left + rect.width / 2 - menuWidth / 2;
      top = rect.bottom + 8;
    }
    left = Math.max(8, Math.min(left, window.innerWidth - menuWidth - 8));
    top = Math.max(8, Math.min(top, window.innerHeight - menu.offsetHeight - 8));
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
  }

  function selectCategory(id, animate) {
    state.selectedCategory = id;
    if (state.settings.remember_category) lsSet(LS_CATEGORY, String(id));
    updateCategoryActive();
    renderGrid(animate !== false);
    els.scrollArea.scrollTop = 0;
  }

  categoryList.addEventListener('click', function (event) {
    var subBtn = event.target.closest('.sub-item');
    if (subBtn) {
      closeSubMenus(null);
      selectCategory(subBtn.getAttribute('data-cat'));
      return;
    }
    var btn = event.target.closest('.capsule');
    if (!btn) return;
    var id = btn.getAttribute('data-cat');
    var item = btn.closest('.category-item');
    var menu = document.querySelector('.sub-menu[data-menu="' + id + '"]');
    var willOpen = menu ? menu.hidden : false;
    selectCategory(id);
    closeSubMenus(null);
    if (menu && willOpen) {
      item.classList.add('open');
      placeSubMenu(menu, btn);
    }
  });

  /* 单行横滚：滚轮转为横向滚动并钳制范围（left 竖排时不拦截） */
  categoryList.addEventListener('wheel', function (event) {
    if (state.settings.category_flow === 'multi') return;
    if (categoryNav.dataset.position === 'left') return;
    var max = categoryList.scrollWidth - categoryList.clientWidth;
    if (max <= 0) return;
    var delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (!delta) return;
    event.preventDefault();
    closeSubMenus(null);
    categoryList.scrollLeft = Math.max(0, Math.min(max, categoryList.scrollLeft + delta));
  }, { passive: false });

  window.addEventListener('resize', function () { closeSubMenus(null); });

  /* 跨过 640px 断点时重新合并 mobile_overrides 并应用 */
  var lastNarrow = window.innerWidth <= 640;
  window.addEventListener('resize', function () {
    var narrow = window.innerWidth <= 640;
    if (narrow === lastNarrow) return;
    lastNarrow = narrow;
    if (!state.rawSettings) return;
    state.settings = mergeSettings(state.rawSettings);
    applySettings();
  });
  categoryList.addEventListener('scroll', function () { closeSubMenus(null); }, { passive: true });

  /* ---------------- 书签卡片 ---------------- */

  function visibleBookmarks() {
    var list = sortedBy(state.bookmarks);
    var q = state.query.trim().toLowerCase();
    var selected = String(state.selectedCategory);
    var childIds = selected === 'all' ? null : descendantIdSet(selected);
    var inCategory = function (b) {
      if (selected === 'all') return true;
      return String(b.category_id) === selected || !!(childIds && childIds[String(b.category_id)]);
    };
    if (state.engineId === 'local' && q) {
      return list.filter(function (b) {
        if (!inCategory(b)) return false;
        var cat = categoryById(b.category_id);
        var parent = cat && cat.parent_id ? categoryById(cat.parent_id) : null;
        var haystack = [b.title, b.description, b.url,
          cat ? cat.name : '', parent ? parent.name : ''].join(' ').toLowerCase();
        return haystack.indexOf(q) >= 0;
      });
    }
    if (selected === 'all') return list;
    return list.filter(inCategory);
  }

  function hueOf(text) {
    var hash = 0;
    for (var i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    return hash % 360;
  }

  function initialHtml(bookmark) {
    var title = String(bookmark.title || '?').trim() || '?';
    var letter = esc(title.charAt(0).toUpperCase());
    var hue = hueOf(title + (bookmark.url || ''));
    return '<span class="initial" style="background:linear-gradient(135deg,'
      + 'hsl(' + hue + ',78%,58%),hsl(' + ((hue + 42) % 360) + ',82%,46%))">'
      + letter + '</span>';
  }

  var copySvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';

  function cardHtml(bookmark, index, animate) {
    var s = state.settings;
    var style = ['style1', 'style2', 'style3'].indexOf(s.card_style) >= 0 ? s.card_style : 'style2';
    var classes = 'card card-' + style;
    var inlineStyle = '';
    if (animate) {
      var anim = s.card_animation;
      if (anim === 'random') anim = ANIMATIONS[Math.floor(Math.random() * ANIMATIONS.length)];
      if (ANIMATIONS.indexOf(anim) < 0) anim = 'slideUp';
      classes += ' anim anim-' + anim;
      inlineStyle += 'animation-delay:' + Math.min(index * 40, 400) + 'ms;';
      if (anim === 'converge') {
        var cols = window.innerWidth <= 640
          ? Math.round(clampNum(s.mobile_grid_cols, 2, 1, 4))
          : Math.round(clampNum(s.grid_cols, 5, 1, 10));
        var col = index % cols;
        var row = Math.floor(index / cols);
        var dx = Math.round((col - (cols - 1) / 2) * -44);
        var dy = row % 2 === 0 ? 52 : -52;
        inlineStyle += '--dx:' + dx + 'px;--dy:' + dy + 'px;';
      }
    }
    var bookmarkUrl = safeHttpUrl(bookmark.url);
    var iconUrl = bookmark.icon
      ? safeImageUrl(bookmark.icon)
      : '/api/icon?url=' + encodeURIComponent(bookmarkUrl || '');
    if (!iconUrl) iconUrl = '/api/icon?url=' + encodeURIComponent(bookmarkUrl || '');
    return '<a class="' + classes + '" href="' + esc(bookmarkUrl || '#') + '"'
      + ' target="_blank" rel="noopener noreferrer"'
      + (inlineStyle ? ' style="' + inlineStyle + '"' : '')
      + ' data-title="' + esc(bookmark.title || '') + '" data-url="' + esc(bookmarkUrl) + '">'
      + '<span class="card-icon"><img class="card-icon-img" src="' + esc(iconUrl) + '" alt="" loading="lazy"></span>'
      + '<span class="card-main">'
      + '<span class="card-title">' + esc(bookmark.title || bookmark.url || '未命名')
      + (bookmark.is_private ? '<span class="card-private-badge">🔒 私密</span>' : '') + '</span>'
      + (bookmark.description
        ? '<span class="card-desc">' + esc(bookmark.description) + '</span>' : '')
      + '</span>'
      + '<button type="button" class="card-copy" data-copy="' + esc(bookmarkUrl) + '"'
      + ' title="复制链接" aria-label="复制链接">' + copySvg + '</button>'
      + '</a>';
  }

  function renderGrid(animate) {
    if (!state.loaded) return;
    var reduced = state.settings.respect_reduced_motion
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var list = visibleBookmarks();
    els.grid.innerHTML = list.map(function (b, i) {
      return cardHtml(b, i, animate && !reduced);
    }).join('');

    if (list.length) {
      els.emptyState.hidden = true;
      return;
    }
    var q = state.query.trim();
    if (state.engineId === 'local' && q) {
      els.emptyState.innerHTML = '没有找到与「' + esc(q) + '」匹配的书签';
    } else if (!state.bookmarks.length) {
      els.emptyState.innerHTML = '还没有书签<br><a class="btn btn-primary" href="' + esc(adminHref()) + '" style="display:inline-block">去后台添加</a>';
    } else {
      els.emptyState.textContent = '该分类暂无书签';
    }
    els.emptyState.hidden = false;
  }

  /* 图标加载失败 -> 首字母占位（error 事件不冒泡，用捕获） */
  els.grid.addEventListener('error', function (event) {
    var img = event.target;
    if (!img.classList || !img.classList.contains('card-icon-img')) return;
    var card = img.closest('.card');
    var holder = img.parentElement;
    if (holder && card) {
      holder.innerHTML = initialHtml({
        title: card.getAttribute('data-title'),
        url: card.getAttribute('data-url')
      });
    }
  }, true);

  els.grid.addEventListener('click', function (event) {
    var copyBtn = event.target.closest('.card-copy');
    if (!copyBtn) return;
    event.preventDefault();
    event.stopPropagation();
    copyText(copyBtn.getAttribute('data-copy') || '');
  });

  function copyText(text) {
    function done(ok) { toast(ok ? '链接已复制' : '复制失败，请长按链接手动复制'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () {
        done(fallbackCopy(text));
      });
    } else {
      done(fallbackCopy(text));
    }
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  /* ---------------- 搜索与引擎 ---------------- */

  function engineById(id) {
    for (var i = 0; i < Shared.ENGINES.length; i++) {
      if (Shared.ENGINES[i].id === id) return Shared.ENGINES[i];
    }
    return Shared.ENGINES[0];
  }

  function renderEngine() {
    var engine = engineById(state.engineId);
    els.engineIcon.innerHTML = engine.icon;
    els.engineBtn.title = '当前：' + engine.name + '（点击切换）';
    els.searchInput.placeholder = engine.id === 'local'
      ? '搜索书签标题 / 描述 / 链接…'
      : '在 ' + engine.name + ' 搜索，回车跳转';
    els.enginePanel.innerHTML = Shared.ENGINES.map(function (e) {
      return '<button type="button" class="engine-option'
        + (e.id === state.engineId ? ' is-active' : '')
        + '" data-engine="' + esc(e.id) + '" title="' + esc(e.name) + '"'
        + ' aria-label="' + esc(e.name) + '" role="menuitem">' + e.icon + '<span>' + esc(e.name) + '</span></button>';
    }).join('');
  }

  function setEngine(id, focusInput) {
    state.engineId = engineById(id).id;
    lsSet(LS_ENGINE, state.engineId);
    renderEngine();
    closeEnginePanel();
    renderGrid(true);
    if (focusInput) els.searchInput.focus();
  }

  function closeEnginePanel() {
    els.enginePanel.hidden = true;
    els.engineBtn.setAttribute('aria-expanded', 'false');
    document.getElementById('searchWrap')?.classList.remove('engine-open');
  }

  els.engineBtn.addEventListener('click', function (event) {
    event.stopPropagation();
    var open = els.enginePanel.hidden;
    els.enginePanel.hidden = !open;
    els.engineBtn.setAttribute('aria-expanded', String(open));
    document.getElementById('searchWrap')?.classList.toggle('engine-open', open);
  });

  els.enginePanel.addEventListener('click', function (event) {
    var btn = event.target.closest('.engine-option');
    if (btn) setEngine(btn.getAttribute('data-engine'), true);
  });

  function submitSearch() {
    var q = els.searchInput.value.trim();
    if (!q) { els.searchInput.focus(); return; }
    var engine = engineById(state.engineId);
    if (engine.id === 'local') {
      var first = visibleBookmarks()[0];
      if (first && first.url) window.open(first.url, '_blank', 'noopener');
      else toast('没有匹配的书签');
      return;
    }
    var url = engine.url.replace('{q}', encodeURIComponent(q));
    window.open(url, '_blank', 'noopener');
  }

  els.searchInput.addEventListener('input', function () {
    state.query = els.searchInput.value;
    els.searchClear.hidden = !state.query;
    if (state.engineId === 'local') renderGrid(false);
  });
  els.searchInput.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitSearch();
    }
  });
  els.searchGo.addEventListener('click', submitSearch);
  els.searchClear.addEventListener('click', function () {
    els.searchInput.value = '';
    state.query = '';
    els.searchClear.hidden = true;
    renderGrid(true);
    els.searchInput.focus();
  });

  /* ---------------- 一言与屏保 ---------------- */

  function showHitokoto(text, from) {
    state.hitokotoText = text;
    state.hitokotoFrom = from || '';
    els.hitokotoText.textContent = state.settings.hitokoto_brackets ? '「 ' + text + ' 」' : text;
    els.hitokotoFrom.textContent = '';
    els.hitokotoFrom.hidden = true; /* 底部一言不显示作者，全屏屏保才显示 */
    els.hitokotoBar.hidden = false;
  }

  function loadHitokoto() {
    var s = state.settings;
    if (s.hide_hitokoto) {
      els.hitokotoBar.hidden = true;
      return;
    }
    if (document.body.classList.contains('is-preview')) {
      showHitokoto(state.hitokotoText || '生活明朗，万物可爱。', state.hitokotoFrom || '');
      return;
    }
    if (state.hitokotoText && !(s.hitokoto_custom && s.hitokoto_custom.trim())) {
      els.hitokotoBar.hidden = false;
      return;
    }
    if (s.hitokoto_custom && s.hitokoto_custom.trim()) {
      showHitokoto(s.hitokoto_custom.trim(), '');
      return;
    }
    var controller = ('AbortController' in window) ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 5000) : null;
    fetch('https://v1.hitokoto.cn/', controller ? { signal: controller.signal } : undefined)
      .then(function (res) {
        if (!res.ok) throw new Error('hitokoto ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (timer) clearTimeout(timer);
        if (!data || !data.hitokoto) throw new Error('empty');
        var from = '';
        if (data.from_who && data.from) from = '—— ' + data.from_who + '《' + data.from + '》';
        else if (data.from) from = '——《' + data.from + '》';
        else if (data.from_who) from = '—— ' + data.from_who;
        showHitokoto(String(data.hitokoto), from);
      })
      .catch(function () {
        if (timer) clearTimeout(timer);
        showHitokoto('生活明朗，万物可爱。', '');
      });
  }

  function openScreensaver() {
    if (!state.hitokotoText) return;
    els.screensaverHitokoto.textContent = state.settings.hitokoto_brackets ? '「 ' + state.hitokotoText + ' 」' : state.hitokotoText;
    els.screensaverFrom.textContent = state.hitokotoFrom;
    els.screensaverFrom.hidden = !state.hitokotoFrom;
    els.screensaver.classList.toggle('is-bold', !!state.settings.screensaver_bold);
    els.screensaver.classList.toggle('has-shadow', !!state.settings.screensaver_shadow);
    els.screensaver.hidden = false;
    document.body.classList.add('screensaver-open');
    tickClock();
    if (!document.body.classList.contains('is-preview') && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
  }

  function closeScreensaver() {
    els.screensaver.hidden = true;
    document.body.classList.remove('screensaver-open');
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
  }
  document.addEventListener('fullscreenchange', function () {
    if (!document.fullscreenElement) { els.screensaver.hidden = true; document.body.classList.remove('screensaver-open'); }
  });

  els.hitokoto.addEventListener('click', openScreensaver);
  els.screensaver.addEventListener('click', closeScreensaver);

  /* ---------------- 公告 ---------------- */

  function maybeShowAnnouncement() {
    var desc = state.settings.site_description || '';
    if (!desc.trim()) return;
    if (lsGet(LS_ANNOUNCE) === desc) return;
    els.announceSite.textContent = state.settings.site_name;
    els.announceBody.textContent = desc;
    els.announceMask.hidden = false;
  }

  els.announceOk.addEventListener('click', function () {
    els.announceMask.hidden = true;
  });
  els.announceNever.addEventListener('click', function () {
    lsSet(LS_ANNOUNCE, state.settings.site_description || '');
    els.announceMask.hidden = true;
  });
  els.announceMask.addEventListener('click', function (event) {
    if (event.target === els.announceMask) els.announceMask.hidden = true;
  });

  /* ---------------- 访客投稿 ---------------- */

  function fillSubmitCategories() {
    var html = '<option value="">不指定分类</option>';
    topCategories().forEach(function (cat) {
      if (cat.is_private) return; /* 私密分类不允许投稿 */
      html += '<option value="' + esc(cat.id) + '">' + esc(cat.name) + '</option>';
      descendantsOf(cat.id).forEach(function (child) {
        if (child.is_private) return;
        var depth = 0;
        var p = child;
        while (p && p.parent_id && depth < 50) {
          p = categoryById(p.parent_id);
          if (!p) break;
          depth += 1;
        }
        var indent = new Array(depth + 1).join('　');
        html += '<option value="' + esc(child.id) + '">' + esc(indent + '└ ' + child.name) + '</option>';
      });
    });
    els.submitCategory.innerHTML = html;
  }

  els.submitBtn.addEventListener('click', function () {
    fillSubmitCategories();
    els.submitError.hidden = true;
    els.submitMask.hidden = false;
    var first = els.submitForm.querySelector('input[name="title"]');
    if (first) first.focus();
  });
  els.submitCancel.addEventListener('click', function () {
    els.submitMask.hidden = true;
  });
  els.submitMask.addEventListener('click', function (event) {
    if (event.target === els.submitMask) els.submitMask.hidden = true;
  });

  els.submitForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var data = new FormData(els.submitForm);
    var title = String(data.get('title') || '').trim();
    var url = String(data.get('url') || '').trim();
    var description = String(data.get('description') || '').trim();
    var categoryId = String(data.get('category_id') || '');

    function fail(message) {
      els.submitError.textContent = message;
      els.submitError.hidden = false;
    }
    if (!title) return fail('请填写标题');
    if (!url) return fail('请填写链接');
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    try {
      var parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('protocol');
    } catch (e) {
      return fail('链接格式不正确，请检查后重试');
    }
    els.submitError.hidden = true;
    els.submitSend.disabled = true;
    els.submitSend.textContent = '提交中…';
    Shared.api('/api/submit', {
      method: 'POST',
      body: {
        title: title,
        url: url,
        description: description,
        category_id: categoryId ? Number(categoryId) : null
      }
    }).then(function () {
      els.submitMask.hidden = true;
      els.submitForm.reset();
      toast('投稿已提交，等待管理员审核');
    }).catch(function (err) {
      fail(err.message || '提交失败，请稍后再试');
    }).finally(function () {
      els.submitSend.disabled = false;
      els.submitSend.textContent = '提交投稿';
    });
  });

  /* ---------------- 全局交互 ---------------- */

  document.addEventListener('click', function (event) {
    if (!els.searchBox.contains(event.target)) closeEnginePanel();
    var subBtn = event.target.closest('.sub-item');
    if (subBtn) {
      closeSubMenus(null);
      selectCategory(subBtn.getAttribute('data-cat'));
      return;
    }
    if (!categoryNav.contains(event.target) && !event.target.closest('.sub-menu')) closeSubMenus(null);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      if (!els.screensaver.hidden) closeScreensaver();
      else if (!els.submitMask.hidden) els.submitMask.hidden = true;
      else if (!els.announceMask.hidden) els.announceMask.hidden = true;
      else {
        closeEnginePanel();
        closeSubMenus(null);
      }
      return;
    }
    if (event.key === '/' && state.settings.search_enabled) {
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT'
        && els.screensaver.hidden && els.submitMask.hidden && els.announceMask.hidden) {
        event.preventDefault();
        els.searchInput.focus();
      }
    }
  });

  /* ---------------- 壁纸库 / 主题色 / 极简模式（访客本地偏好） ---------------- */

  var LS_WP = 'baja_wallpaper_prefs';
  var LS_MINIMAL = 'baja_minimal';
  var wpPrefs = { url: '', shade: null, blur: null, follow: true, hue: null, minimalClean: true };
  try {
    var savedWp = JSON.parse(lsGet(LS_WP) || 'null');
    if (savedWp && typeof savedWp === 'object') {
      Object.keys(wpPrefs).forEach(function (k) {
        if (savedWp[k] !== undefined) wpPrefs[k] = savedWp[k];
      });
    }
  } catch (e) { /* 忽略损坏的本地偏好 */ }

  function saveWpPrefs() { lsSet(LS_WP, JSON.stringify(wpPrefs)); }

  var GRADIENTS = [
    ['深海', 'linear-gradient(160deg,#0f2027,#203a43,#2c5364)'],
    ['晚霞', 'linear-gradient(160deg,#ff9966,#ff5e62)'],
    ['紫夜', 'linear-gradient(160deg,#232526,#6a3093)'],
    ['青柠', 'linear-gradient(160deg,#11998e,#38ef7d)'],
    ['樱粉', 'linear-gradient(160deg,#ee9ca7,#ffdde1)'],
    ['墨蓝', 'linear-gradient(160deg,#141e30,#35577d)']
  ];

  function setAccentHue(hue) {
    var root = document.documentElement.style;
    /* 与博客 Mizuki 一致：--primary = oklch(0.70 0.14 hue) */
    root.setProperty('--hue', hue);
    root.setProperty('--blue-1', 'oklch(0.80 0.10 ' + hue + ')');
    root.setProperty('--blue-2', 'oklch(0.70 0.14 ' + hue + ')');
    root.setProperty('--blue-3', 'oklch(0.58 0.15 ' + hue + ')');
  }
  function clearAccent() {
    var root = document.documentElement.style;
    ['--hue', '--blue-1', '--blue-2', '--blue-3'].forEach(function (k) { root.removeProperty(k); });
  }

  /* 从壁纸提取主色调色相（跨域失败则保持原主题色） */
  function extractHue(url, done) {
    var img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function () {
      try {
        var c = document.createElement('canvas');
        c.width = 32; c.height = 32;
        var ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 32, 32);
        var data = ctx.getImageData(0, 0, 32, 32).data;
        var r = 0, g = 0, b = 0, n = 0;
        for (var i = 0; i < data.length; i += 16) {
          var mx = Math.max(data[i], data[i + 1], data[i + 2]);
          var mn = Math.min(data[i], data[i + 1], data[i + 2]);
          if (mx - mn < 24) continue; /* 跳过灰白像素，只统计有色彩的 */
          r += data[i]; g += data[i + 1]; b += data[i + 2]; n += 1;
        }
        if (!n) return done(null);
        r /= n; g /= n; b /= n;
        var mx2 = Math.max(r, g, b), mn2 = Math.min(r, g, b), d = mx2 - mn2;
        if (!d) return done(null);
        var h;
        if (mx2 === r) h = ((g - b) / d) % 6;
        else if (mx2 === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        done(Math.round(((h * 60) + 360) % 360));
      } catch (e) { done(null); }
    };
    img.onerror = function () { done(null); };
    img.src = url;
  }

  function isMinimal() { return document.body.classList.contains('minimal'); }

  function applyWallpaperPrefs() {
    var s = state.settings;
    var root = document.documentElement.style;
    var clean = isMinimal() && wpPrefs.minimalClean;

    if (wpPrefs.url) {
      if (wpPrefs.url.indexOf('gradient:') === 0) {
        els.wallpaperPicture.hidden = true;
        document.body.style.background = wpPrefs.url.slice(9);
      } else {
        document.body.style.background = '';
        els.wallpaperImg.src = wpPrefs.url;
        els.wallpaperMobileSource.removeAttribute('srcset');
        els.wallpaperPicture.hidden = false;
      }
    } else {
      document.body.style.background = '';
      if (s.wallpaper || s.wallpaper_mobile) {
        els.wallpaperImg.src = s.wallpaper || s.wallpaper_mobile;
        if (s.wallpaper_mobile) els.wallpaperMobileSource.srcset = s.wallpaper_mobile;
        els.wallpaperPicture.hidden = false;
      } else {
        els.wallpaperPicture.hidden = true;
      }
    }

    var shadeEl = document.querySelector('.wallpaper-shade');
    if (clean) {
      shadeEl.style.background = 'transparent';
      root.setProperty('--blur', '0px');
      root.setProperty('--blur-mobile', '0px');
    } else {
      if (wpPrefs.shade === null || wpPrefs.shade === undefined) {
        shadeEl.style.background = '';
      } else {
        var dark = document.documentElement.dataset.theme === 'dark';
        shadeEl.style.background = dark
          ? 'rgba(4,10,24,' + (wpPrefs.shade / 100) + ')'
          : 'rgba(226,238,255,' + (wpPrefs.shade / 100) + ')';
      }
      if (wpPrefs.blur !== null && wpPrefs.blur !== undefined) {
        root.setProperty('--blur', wpPrefs.blur + 'px');
        root.setProperty('--blur-mobile', wpPrefs.blur + 'px');
      } else {
        /* 退出极简模式时恢复站长设置的虚化值 */
        var baseBlur = clampNum(s.blur, 0, 0, 60);
        var baseBlurMobile = (s.blur_mobile === '' || s.blur_mobile === null || s.blur_mobile === undefined)
          ? baseBlur : clampNum(s.blur_mobile, baseBlur, 0, 60);
        root.setProperty('--blur', baseBlur + 'px');
        root.setProperty('--blur-mobile', baseBlurMobile + 'px');
      }
    }

    if (wpPrefs.hue !== null && wpPrefs.hue !== undefined) setAccentHue(wpPrefs.hue);
    else if (!wpPrefs.follow) clearAccent();
    /* follow 且无手动色相时，选壁纸那一刻已提取并写入 hue */
  }

  function pickWallpaper(url) {
    wpPrefs.url = url;
    if (wpPrefs.follow && url && url.indexOf('gradient:') !== 0) {
      extractHue(url, function (hue) {
        if (hue !== null) { wpPrefs.hue = hue; saveWpPrefs(); syncWpPanel(); }
        applyWallpaperPrefs();
      });
    }
    saveWpPrefs();
    applyWallpaperPrefs();
    syncWpPanel();
  }

  /* 壁纸库候选：Bing 每日 + 随机风景 + 渐变 */
  var wpSeedBase = Math.floor(Math.random() * 100000);
  function wpCandidates() {
    var list = [
      { name: '站长壁纸', url: '', thumb: '' },
      { name: 'Bing 每日', url: 'https://bing.biturl.top/?resolution=1920&format=image&index=0&mkt=zh-CN',
        thumb: 'https://bing.biturl.top/?resolution=320&format=image&index=0&mkt=zh-CN' }
    ];
    for (var i = 0; i < 6; i += 1) {
      var seed = 'baja' + (wpSeedBase + i);
      list.push({
        name: '风景 ' + (i + 1),
        url: 'https://picsum.photos/seed/' + seed + '/1920/1080',
        thumb: 'https://picsum.photos/seed/' + seed + '/320/180'
      });
    }
    GRADIENTS.forEach(function (g) {
      list.push({ name: g[0], url: 'gradient:' + g[1], thumb: '', gradient: g[1] });
    });
    return list;
  }

  function renderWpGrid() {
    var grid = $('wpGrid');
    grid.innerHTML = '';
    wpCandidates().forEach(function (item) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wp-thumb' + (wpPrefs.url === item.url ? ' is-active' : '');
      btn.title = item.name;
      if (item.gradient) btn.style.background = item.gradient;
      else if (item.thumb) btn.style.backgroundImage = 'url("' + item.thumb + '")';
      else btn.classList.add('wp-thumb-default');
      var label = document.createElement('span');
      label.textContent = item.name;
      btn.appendChild(label);
      btn.addEventListener('click', function () { pickWallpaper(item.url); });
      grid.appendChild(btn);
    });
  }

  function syncWpPanel() {
    $('wpShade').value = wpPrefs.shade === null || wpPrefs.shade === undefined ? 18 : wpPrefs.shade;
    $('wpShadeVal').textContent = $('wpShade').value;
    $('wpBlur').value = wpPrefs.blur === null || wpPrefs.blur === undefined ? 0 : wpPrefs.blur;
    $('wpBlurVal').textContent = $('wpBlur').value;
    $('wpFollow').checked = !!wpPrefs.follow;
    $('wpMinimalClean').checked = wpPrefs.minimalClean !== false;
    $('wpHue').value = wpPrefs.hue === null || wpPrefs.hue === undefined ? 240 : wpPrefs.hue;
    $('wpHueVal').textContent = $('wpHue').value;
    renderWpGrid();
  }

  function setMinimal(on) {
    document.body.classList.toggle('minimal', on);
    lsSet(LS_MINIMAL, on ? '1' : null);
    applyWallpaperPrefs();
    if (on) toast('极简模式：点时钟或按 Esc 退出');
  }

  $('wallpaperBtn').addEventListener('click', function () {
    syncWpPanel();
    $('wallpaperMask').hidden = false;
  });
  $('wpDone').addEventListener('click', function () { $('wallpaperMask').hidden = true; });
  $('wallpaperMask').addEventListener('click', function (e) {
    if (e.target === $('wallpaperMask')) $('wallpaperMask').hidden = true;
  });
  $('wpRefresh').addEventListener('click', function () {
    wpSeedBase = Math.floor(Math.random() * 100000);
    renderWpGrid();
  });
  $('wpCustomApply').addEventListener('click', function () {
    var url = $('wpCustomUrl').value.trim();
    if (!/^https?:\/\//i.test(url)) { toast('请输入 http(s) 图片链接'); return; }
    pickWallpaper(url);
  });
  $('wpShade').addEventListener('input', function () {
    wpPrefs.shade = Number(this.value);
    $('wpShadeVal').textContent = this.value;
    saveWpPrefs(); applyWallpaperPrefs();
  });
  $('wpBlur').addEventListener('input', function () {
    wpPrefs.blur = Number(this.value);
    $('wpBlurVal').textContent = this.value;
    saveWpPrefs(); applyWallpaperPrefs();
  });
  $('wpFollow').addEventListener('change', function () {
    wpPrefs.follow = this.checked;
    if (this.checked && wpPrefs.url && wpPrefs.url.indexOf('gradient:') !== 0) {
      pickWallpaper(wpPrefs.url);
    }
    saveWpPrefs(); applyWallpaperPrefs();
  });
  $('wpMinimalClean').addEventListener('change', function () {
    wpPrefs.minimalClean = this.checked;
    saveWpPrefs(); applyWallpaperPrefs();
  });
  $('wpHue').addEventListener('input', function () {
    wpPrefs.hue = Number(this.value);
    $('wpHueVal').textContent = this.value;
    saveWpPrefs(); applyWallpaperPrefs();
  });
  $('wpReset').addEventListener('click', function () {
    wpPrefs = { url: '', shade: null, blur: null, follow: true, hue: null, minimalClean: true };
    saveWpPrefs(); clearAccent(); applySettings(); syncWpPanel();
    toast('已恢复站长默认壁纸');
  });

  /* 点时钟进出极简模式 */
  els.clockBlock.title = '点击切换极简模式';
  els.clockBlock.addEventListener('click', function () { setMinimal(!isMinimal()); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isMinimal()) setMinimal(false);
  });
  if (lsGet(LS_MINIMAL) === '1') document.body.classList.add('minimal');

  /* 手机端左侧分类收纳抽屉 */
  var drawerBtn = document.createElement('button');
  drawerBtn.type = 'button';
  drawerBtn.className = 'cat-drawer-btn';
  drawerBtn.textContent = '☰ 分类';
  document.getElementById('searchWrap').insertAdjacentElement('afterend', drawerBtn);
  var drawerMask = document.createElement('div');
  drawerMask.className = 'cat-drawer-mask';
  document.querySelector('.app').appendChild(drawerMask); /* 与抽屉同层级，避免模糊罩盖住抽屉 */
  drawerBtn.addEventListener('click', function () { document.body.classList.add('drawer-open'); });
  drawerMask.addEventListener('click', function () { document.body.classList.remove('drawer-open'); });
  categoryNav.addEventListener('wheel', function (e) {
    if (categoryNav.dataset.position !== 'left') return;
    var max = categoryList.scrollHeight - categoryList.clientHeight;
    if (max <= 0) return;
    e.preventDefault();
    e.stopPropagation();
    categoryList.scrollTop += e.deltaY;
  }, { passive: false });
  categoryList.addEventListener('click', function (e) {
    if (e.target.closest('.capsule') && !e.target.closest('.sub-menu')) {
      setTimeout(function () { document.body.classList.remove('drawer-open'); }, 60);
    }
  });

  /* ---------------- 数据加载 ---------------- */

  function load() {
    /* 扩展环境：等 config.js 把站点地址同步进 localStorage 再请求，避免竞态 Failed to fetch */
    if (window.__bajaConfigReady && !load._waited) {
      load._waited = true;
      return window.__bajaConfigReady.then(function () { return load(); });
    }
    els.loadingState.hidden = false;
    els.emptyState.hidden = true;
    return Shared.api('/api/public').then(function (data) {
      data = data || {};
      lsSet('baja_public_cache', JSON.stringify(data));
      state.settings = mergeSettings(data.settings);
      state.rawSettings = data.settings || null;
      state.categories = Array.isArray(data.categories) ? data.categories : [];
      state.bookmarks = Array.isArray(data.bookmarks) ? data.bookmarks : [];
      state.authed = !!data.authed;
      state.needsSetup = !!data.needsSetup;
      state.loaded = true;

      applySettings();
      els.setupBanner.hidden = !state.needsSetup;

      /* 记住分类：设置开启且记录的分类仍存在才恢复 */
      state.selectedCategory = 'all';
      if (state.settings.remember_category) {
        var saved = lsGet(LS_CATEGORY);
        if (saved && (saved === 'all' || categoryById(saved))) {
          state.selectedCategory = saved;
        }
      } else {
        lsSet(LS_CATEGORY, null);
      }

      renderCategories();
      renderGrid(true);
      document.body.classList.add('is-loaded');
      loadHitokoto();
      maybeShowAnnouncement();
    }).catch(function (err) {
      var cached = null;
      try { cached = JSON.parse(lsGet('baja_public_cache') || 'null'); } catch (e) { cached = null; }
      if (cached) {
        state.settings = mergeSettings(cached.settings);
        state.rawSettings = cached.settings || null;
        state.categories = Array.isArray(cached.categories) ? cached.categories : [];
        state.bookmarks = Array.isArray(cached.bookmarks) ? cached.bookmarks : [];
        state.loaded = true;
        applySettings();
        renderCategories();
        renderGrid(true);
        loadHitokoto();
        toast('网络异常，已显示本地缓存');
        return;
      }
      state.loaded = false;
      els.emptyState.innerHTML = '加载失败：' + esc(err.message || '网络异常') + (localStorage.getItem('baja_api_base') ? '（接口：' + esc(localStorage.getItem('baja_api_base')) + '）' : '（未配置站点地址，请打开扩展设置填写）')
        + '<br><button type="button" class="btn btn-primary" id="retryBtn">重新加载</button>';
      els.emptyState.hidden = false;
      var retry = $('retryBtn');
      if (retry) retry.addEventListener('click', load);
      /* 即使接口失败也按默认设置呈现时钟与搜索 */
      applySettings();
      loadHitokoto();
    }).finally(function () {
      els.loadingState.hidden = true;
    });
  }

  /* ---------------- 初始化 ---------------- */

  var savedEngine = lsGet(LS_ENGINE);
  if (savedEngine && Shared.ENGINES.some(function (e) { return e.id === savedEngine; })) {
    state.engineId = savedEngine;
  }
  /* 先用上次缓存的设置渲染，避免刷新时先闪默认时钟再变真实样式 */
  try {
    var bootCache = JSON.parse(lsGet('baja_public_cache') || 'null');
    if (bootCache && bootCache.settings) {
      state.settings = mergeSettings(bootCache.settings);
      state.rawSettings = bootCache.settings;
    }
  } catch (e) { /* 无缓存用默认 */ }
  applySettings();
  renderEngine();
  tickClock();
  setInterval(tickClock, 1000);
  if (new URLSearchParams(location.search).get('preview') === '1') {
    /* 后台预览模式：不请求接口，接收后台 postMessage 的草稿设置与数据，用真实首页渲染 */
    document.body.classList.add('is-preview');
    els.loadingState.hidden = true;
    window.addEventListener('message', function (e) {
      /* 仅接受同源父页面（后台预览 iframe）发来的消息 */
      if (window.parent === window || e.source !== window.parent || e.origin !== window.location.origin) return;
      var msg = e.data || {};
      if (msg.type === 'baja-preview') {
        if (!msg.settings || typeof msg.settings !== 'object') return;
        state.settings = mergeSettings(msg.settings);
        state.rawSettings = msg.settings;
        state.categories = Array.isArray(msg.categories) ? msg.categories : [];
        state.bookmarks = Array.isArray(msg.bookmarks) ? msg.bookmarks : [];
        state.authed = true;
        state.loaded = true;
        applySettings();
        renderCategories();
        renderGrid(false);
        document.body.classList.add('is-loaded');
        loadHitokoto();
      } else if (msg.type === 'baja-preview-replay') {
        renderGrid(true);
      } else if (msg.type === 'baja-preview-screensaver') {
        openScreensaver(false);
      } else if (msg.type === 'baja-preview-announce') {
        els.announceSite.textContent = state.settings.site_name;
        els.announceBody.textContent = state.settings.site_description || '（站点描述为空）';
        els.announceMask.hidden = false;
      }
    });
    if (window.parent !== window) window.parent.postMessage({ type: 'baja-preview-ready' }, '*');
  } else {
    load();
  }
})();
