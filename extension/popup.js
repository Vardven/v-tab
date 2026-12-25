const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));
let cfg = {};
function apiBase() {
  return String(cfg.siteUrl || '').replace(/\/$/, '');
}
async function init() {
  cfg = await chrome.storage.sync.get(['siteUrl', 'apiToken']);
  if (!cfg.siteUrl || !cfg.apiToken) {
    $('msg').textContent = '请先在扩展设置里填写站点地址和 API Token';
    $('save').disabled = true;
    chrome.runtime.openOptionsPage();
    return;
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  $('title').value = tab.title || '';
  $('url').value = tab.url || '';
  try {
    const res = await fetch(apiBase() + '/api/categories', {
      headers: { Authorization: 'Bearer ' + cfg.apiToken }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || ('加载失败 ' + res.status));
    const cats = Array.isArray(data.categories) ? data.categories : [];
    $('category').innerHTML = '<option value="">未分类</option>' +
      cats.map((c) =>
        `<option value="${esc(c.id)}">${esc(c.name)}${c.is_private ? ' 🔒' : ''}</option>`).join('');
  } catch (e) { $('msg').textContent = '分类加载失败：' + e.message; }
}
$('save').addEventListener('click', async () => {
  $('msg').textContent = '保存中…';
  try {
    const res = await fetch(apiBase() + '/api/bookmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.apiToken },
      body: JSON.stringify({
        title: $('title').value.trim(),
        url: $('url').value.trim(),
        description: $('desc').value.trim(),
        category_id: $('category').value ? Number($('category').value) : null
      })
    });
    if (!res.ok) throw new Error('保存失败 ' + res.status);
    $('msg').textContent = '✅ 已收藏';
    setTimeout(() => window.close(), 700);
  } catch (e) { $('msg').textContent = '❌ ' + e.message; }
});
$('aiDesc').addEventListener('click', async () => {
  $('msg').textContent = 'AI 生成中…';
  try {
    const res = await fetch(apiBase() + '/api/ai-description', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.apiToken },
      body: JSON.stringify({ title: $('title').value.trim(), url: $('url').value.trim() })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || ('失败 ' + res.status));
    $('desc').value = data.description || '';
    $('msg').textContent = '';
  } catch (e) { $('msg').textContent = '❌ ' + e.message; }
});
init();
