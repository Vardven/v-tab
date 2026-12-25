/* V Tab（微书签管理） 共享层：设置默认值、搜索引擎、通用工具。首页与后台共用。 */
(function () {
  'use strict';

  var DEFAULT_SETTINGS = {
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
    category_position: 'below_search',
    category_flow: 'single',
    remember_category: false,
    search_enabled: true,
    card_style: 'style2',
    grid_cols: 5,
    mobile_grid_cols: 2,
    card_animation: 'slideUp',
    respect_reduced_motion: false,
    wallpaper: '',
    wallpaper_mobile: '',
    blur: 0,
    blur_mobile: '',
    dark_mode: 'auto',
    title_size: 28,
    hitokoto_size: 16, hitokoto_color: '', hitokoto_font: '', clock_font: '', clock_jump: true, clock_size_minimal: 0, clock_seconds: true, clock_show_date: true, clock_lunar: true, clock_weekday: true, 
    card_title_size: 15,
    card_desc_size: 13,
    allow_submit: false,
    mobile_overrides: '', global_font: 'zenmaru',
    api_token: ''
  };

  /* 图标为内联 SVG 字符串（currentColor 着色）；url 中 {q} 为已编码关键词占位符，
     站内搜索无外部地址，url 为空字符串。 */
  var ENGINES = [
    {
      id: 'local',
      name: '站内',
      url: '',
      searchUrl: '',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.6-4.6"/><path d="M8.5 11h5M11 8.5v5"/></svg>'
    },
    {
      id: 'google',
      name: 'Google',
      url: 'https://www.google.com/search?q={q}',
      searchUrl: 'https://www.google.com/search?q={q}',
      icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.23c0-.79-.07-1.54-.2-2.23H12v4.51h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.23c1.9-1.75 2.99-4.32 2.99-7.8Z"/><path fill="#34A853" d="M12 22c2.72 0 5-.9 6.61-2.45l-3.23-2.5c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.76-5.59-4.13H3.08v2.59A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.41 13.88a6 6 0 0 1 0-3.76V7.53H3.08a10 10 0 0 0 0 8.94l3.33-2.59Z"/><path fill="#EA4335" d="M12 5.99c1.47 0 2.79.5 3.82 1.5l2.86-2.87A9.98 9.98 0 0 0 12 2 10 10 0 0 0 3.08 7.53l3.33 2.59C7.2 7.75 9.4 5.99 12 5.99Z"/></svg>'
    },
    {
      id: 'baidu',
      name: '百度',
      url: 'https://www.baidu.com/s?wd={q}',
      searchUrl: 'https://www.baidu.com/s?wd={q}',
      icon: '<svg viewBox="0 0 24 24" fill="#306EFF" aria-hidden="true"><ellipse cx="12" cy="16.2" rx="5.4" ry="4.6"/><ellipse cx="4.6" cy="11.4" rx="2" ry="2.7" transform="rotate(-18 4.6 11.4)"/><ellipse cx="8.6" cy="7.6" rx="2.1" ry="2.9" transform="rotate(-6 8.6 7.6)"/><ellipse cx="13.6" cy="7.2" rx="2.1" ry="2.9" transform="rotate(6 13.6 7.2)"/><ellipse cx="18.2" cy="10.2" rx="2" ry="2.7" transform="rotate(18 18.2 10.2)"/></svg>'
    },
    {
      id: 'bing',
      name: '必应',
      url: 'https://www.bing.com/search?q={q}',
      searchUrl: 'https://www.bing.com/search?q={q}',
      icon: '<svg viewBox="0 0 24 24" fill="#008373" aria-hidden="true"><path d="M6.2 3.4 4 4v13.7c0 1.1.6 1.9 1.6 2.3l4.7 1.7c.6.2 1.2.1 1.7-.3l7.1-5.3c.9-.7 1.2-1.7.8-2.8-.4-1-1.3-1.6-2.4-1.6H11l4.7-2.1c.5-.2.7-.8.4-1.3L13 3.6c-.3-.5-.9-.7-1.5-.5L6.2 3.4Zm2 13.9V6.9l1.6.6v3.9l3.7-.6 2 .1-4.5 3.3-2.8 3.1Z"/></svg>'
    },
    {
      id: 'github',
      name: 'Github',
      url: 'https://github.com/search?q={q}&type=repositories',
      searchUrl: 'https://github.com/search?q={q}&type=repositories',
      icon: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>'
    }
  ];


  /* 一言可选字体：value -> [名称, font-family, 需加载的 CSS] */
  var FONTS = [
    ['', '跟随全局', '', ''],
    ['zenmaru', 'Zen Maru Gothic', '"Zen Maru Gothic","PingFang SC","Microsoft YaHei",sans-serif', 'https://fonts.googleapis.com/css2?family=Zen+Maru+Gothic:wght@500;700&display=swap'],
    ['yahei', '微软雅黑', '"Microsoft YaHei","PingFang SC",sans-serif', ''],
    ['songti', '宋体', '"Songti SC","SimSun",serif', ''],
    ['mono', 'Mono', 'ui-monospace,"Cascadia Mono",Consolas,monospace', ''],
    ['wenkai', '霞鹜文楷', '"LXGW WenKai",serif', 'https://cdn.jsdelivr.net/npm/lxgw-wenkai-webfont@1.7.0/style.css'],
    ['notoserif', '思源宋体', '"Noto Serif SC",serif', 'https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@600&display=swap'],
    ['mashan', '马善政体', '"Ma Shan Zheng",cursive', 'https://fonts.googleapis.com/css2?family=Ma+Shan+Zheng&display=swap'],
    ['zhimang', '志莽行书', '"Zhi Mang Xing",cursive', 'https://fonts.googleapis.com/css2?family=Zhi+Mang+Xing&display=swap'],
    ['longcang', '龙藏体', '"Long Cang",cursive', 'https://fonts.googleapis.com/css2?family=Long+Cang&display=swap'],
    ['kuaile', '站酷快乐体', '"ZCOOL KuaiLe",sans-serif', 'https://fonts.googleapis.com/css2?family=ZCOOL+KuaiLe&display=swap'],
    ['qingke', '站酷庆科黄油体', '"ZCOOL QingKe HuangYou",sans-serif', 'https://fonts.googleapis.com/css2?family=ZCOOL+QingKe+HuangYou&display=swap']
  ];
  function fontById(id) {
    for (var i = 0; i < FONTS.length; i += 1) if (FONTS[i][0] === id) return FONTS[i];
    return FONTS[0];
  }
  var loadedFontCss = {};
  function loadFont(id) {
    var f = fontById(id);
    if (f[3] && !loadedFontCss[f[3]]) {
      loadedFontCss[f[3]] = true;
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = f[3];
      document.head.appendChild(link);
    }
    return f;
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* 只允许 http/https（含协议相对地址），挡掉 javascript:/data: 等可执行协议。 */
  function safeHttpUrl(value) {
    var s = String(value == null ? '' : value).trim();
    return /^(https?:\/\/|\/\/)/i.test(s) ? s : '';
  }

  /* 图片地址：允许 http/https、协议相对、站内根路径，以及常见位图 data URL（拒绝 SVG data URL）。 */
  function safeImageUrl(value) {
    var s = String(value == null ? '' : value).trim();
    if (/^(https?:\/\/|\/\/)/i.test(s)) return s;
    if (/^\/[^/\\]/i.test(s)) return s;
    if (/^data:image\/(png|jpe?g|gif|webp|avif);base64,[a-z0-9+/=\s]+$/i.test(s)) return s;
    return '';
  }

  /* 统一请求封装：JSON 收发，非 2xx 抛出带服务端 error 文案的 Error。 */
  function api(path, options) {
    var opts = options || {};
    var init = {
      method: opts.method || 'GET',
      credentials: 'same-origin',
      headers: {}
    };
    if (opts.headers) {
      Object.keys(opts.headers).forEach(function (k) { init.headers[k] = opts.headers[k]; });
    }
    if (opts.body !== undefined && opts.body !== null) {
      if (typeof opts.body === 'string') {
        init.body = opts.body;
      } else {
        init.headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(opts.body);
      }
    }
    var base = '';
    var token = '';
    try {
      base = localStorage.getItem('baja_api_base') || '';
      token = localStorage.getItem('baja_api_token') || '';
    } catch (e) { /* 忽略 */ }
    if (base && token && !init.headers.Authorization) {
      init.headers.Authorization = 'Bearer ' + token;
    }
    return fetch(base + path, init).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        if (text) {
          try { data = JSON.parse(text); } catch (e) { data = null; }
        }
        if (!res.ok) {
          var msg = (data && data.error) || ('请求失败（' + res.status + '）');
          var err = new Error(msg);
          err.status = res.status;
          err.data = data;
          throw err;
        }
        return data;
      });
    });
  }

  window.BajaShared = {
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    ENGINES: ENGINES,
    FONTS: FONTS,
    fontById: fontById,
    loadFont: loadFont,
    esc: esc,
    safeHttpUrl: safeHttpUrl,
    safeImageUrl: safeImageUrl,
    api: api
  };
})();
