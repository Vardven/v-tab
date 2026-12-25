/* V Tab（微书签管理） 扩展后台：右键菜单收藏 */
chrome.runtime.onInstalled.addListener(() => {
  /* 扩展重新加载/更新后先清空旧菜单，避免重复 id 报错 */
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'baja-save-page',
      title: '收藏此页到 V Tab（微书签管理）',
      contexts: ['page']
    });
    chrome.contextMenus.create({
      id: 'baja-save-link',
      title: '收藏此链接到 V Tab（微书签管理）',
      contexts: ['link']
    });
  });
});

async function saveBookmark(title, url) {
  const { siteUrl, apiToken } = await chrome.storage.sync.get(['siteUrl', 'apiToken']);
  if (!siteUrl || !apiToken) {
    chrome.runtime.openOptionsPage();
    return;
  }
  const res = await fetch(siteUrl.replace(/\/$/, '') + '/api/bookmarks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiToken },
    body: JSON.stringify({ title: title || url, url })
  });
  if (!res.ok) throw new Error('保存失败 ' + res.status);
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  try {
    if (info.menuItemId === 'baja-save-page') await saveBookmark(tab.title, tab.url);
    if (info.menuItemId === 'baja-save-link') await saveBookmark(info.selectionText || info.linkUrl, info.linkUrl);
  } catch (e) {
    console.error(e);
  }
});

/* 更新检查：每天比对仓库 manifest 版本，有新版通知（商店外扩展无法静默自动更新） */
async function checkUpdate() {
  try {
    const res = await fetch('https://raw.githubusercontent.com/Vardven/v-tab/main/extension/manifest.json');
    if (!res.ok) return;
    const remote = await res.json();
    const local = chrome.runtime.getManifest().version;
    const newer = remote.version.split('.').map(Number);
    const cur = local.split('.').map(Number);
    for (let i = 0; i < 3; i += 1) {
      if ((newer[i] || 0) > (cur[i] || 0)) {
        chrome.notifications.create('vtab-update', {
          type: 'basic', iconUrl: chrome.runtime.getURL('icon.png'), title: 'V Tab 扩展有新版本 ' + remote.version,
          message: '点击前往 GitHub 下载新版 zip，解压后在扩展页点「重新加载」。'
        });
        return;
      }
      if ((newer[i] || 0) < (cur[i] || 0)) return;
    }
  } catch (e) { /* 网络失败静默 */ }
}
chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('vtab-update-check', { periodInMinutes: 1440 });
  checkUpdate();
});
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'vtab-update-check') checkUpdate(); });
chrome.notifications.onClicked.addListener((id) => {
  if (id === 'vtab-update') chrome.tabs.create({ url: 'https://github.com/Vardven/v-tab' });
});
