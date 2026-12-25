/* 把扩展设置同步进 localStorage，供首页逻辑读取 API 地址与 Token；
   设置变化时自动刷新。未配置时跳设置页。 */
(function () {
  if (!window.chrome || !chrome.storage) return;
  window.__bajaConfigReady = chrome.storage.sync.get(['siteUrl', 'apiToken']).then(function (cfg) {
    var base = (cfg.siteUrl || '').replace(/\/$/, '');
    var token = cfg.apiToken || '';
    var changed = localStorage.getItem('baja_api_base') !== base ||
      localStorage.getItem('baja_api_token') !== token;
    localStorage.setItem('baja_api_base', base);
    localStorage.setItem('baja_api_token', token);
    var adminBtn = document.getElementById('adminBtnExt') || document.getElementById('adminBtn');
    if (adminBtn && base) { adminBtn.href = base + '/admin/'; adminBtn.target = '_blank'; }
    var setupLink = document.getElementById('setupBannerLink');
    if (setupLink && base) { setupLink.href = base + '/admin/'; setupLink.target = '_blank'; }
    if (!base) { chrome.runtime.openOptionsPage(); return; }
    if (changed && sessionStorage.getItem('baja_cfg_synced')) location.reload();
    sessionStorage.setItem('baja_cfg_synced', '1');
  });
})();
