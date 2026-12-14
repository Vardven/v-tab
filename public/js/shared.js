/* Baja Tab 共享层：设置默认值、搜索引擎、通用工具。首页与后台共用。 */
(function () {
  'use strict';

  var DEFAULT_SETTINGS = {
    site_name: 'Baja Tab',
    site_description: '',
    logo_url: '',
    github_url: 'https://github.com/Vardven/baja-tab',
    show_clock: true,
    clock_size: 64,
    clock_color: '',
    clock_opacity: 100,
    clock_shadow: true,
    clock_bold: true,
    hitokoto_custom: '',
    hide_hitokoto: false,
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
    hitokoto_size: 16,
    card_title_size: 15,
    card_desc_size: 13,
    allow_submit: false,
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
      icon: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.6 12.23c0-.79-.07-1.54-.2-2.23H12v4.51h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.23c1.9-1.75 2.99-4.32 2.99-7.8Z"/><path d="M12 22c2.72 0 5-.9 6.61-2.45l-3.23-2.5c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.76-5.59-4.13H3.08v2.59A10 10 0 0 0 12 22Z"/><path d="M6.41 13.88a6 6 0 0 1 0-3.76V7.53H3.08a10 10 0 0 0 0 8.94l3.33-2.59Z"/><path d="M12 5.99c1.47 0 2.79.5 3.82 1.5l2.86-2.87A9.98 9.98 0 0 0 12 2 10 10 0 0 0 3.08 7.53l3.33 2.59C7.2 7.75 9.4 5.99 12 5.99Z"/></svg>'
    },
    {
      id: 'baidu',
      name: '百度',
      url: 'https://www.baidu.com/s?wd={q}',
      searchUrl: 'https://www.baidu.com/s?wd={q}',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.6-4.6"/><path d="M8.2 13.8c.9-2.2 2.6-4.4 5-5.6-.4 1.9-.2 3.4.6 4.7"/></svg>'
    },
    {
      id: 'bing',
      name: '必应',
      url: 'https://www.bing.com/search?q={q}',
      searchUrl: 'https://www.bing.com/search?q={q}',
      icon: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.2 3.4 4 4v13.7c0 1.1.6 1.9 1.6 2.3l4.7 1.7c.6.2 1.2.1 1.7-.3l7.1-5.3c.9-.7 1.2-1.7.8-2.8-.4-1-1.3-1.6-2.4-1.6H11l4.7-2.1c.5-.2.7-.8.4-1.3L13 3.6c-.3-.5-.9-.7-1.5-.5L6.2 3.4Zm2 13.9V6.9l1.6.6v3.9l3.7-.6 2 .1-4.5 3.3-2.8 3.1Z"/></svg>'
    },
    {
      id: 'github',
      name: 'Github',
      url: 'https://github.com/search?q={q}&type=repositories',
      searchUrl: 'https://github.com/search?q={q}&type=repositories',
      icon: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.4 2.8 7.1 6A9.4 9.4 0 0 1 12 4.8 9.4 9.4 0 0 1 16.9 6l1.7-3.2.5 4.9A8.7 8.7 0 0 1 21.2 12.5c0 3.1-1.7 5.7-4.2 7.1V22h-2.7v-2.3a9.6 9.6 0 0 1-4.6 0V22H7v-2.4C4.5 18.2 2.8 15.6 2.8 12.5a8.7 8.7 0 0 1 2.1-4.8l.5-4.9Z"/></svg>'
    }
  ];

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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
    return fetch(path, init).then(function (res) {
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
    esc: esc,
    api: api
  };
})();
