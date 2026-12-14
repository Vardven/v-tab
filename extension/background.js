/* V Tab（微书签管理） 扩展后台：右键菜单收藏 */
chrome.runtime.onInstalled.addListener(() => {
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
