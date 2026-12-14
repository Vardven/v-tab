const $ = (id) => document.getElementById(id);
chrome.storage.sync.get(['siteUrl', 'apiToken']).then(({ siteUrl, apiToken }) => {
  $('siteUrl').value = siteUrl || '';
  $('apiToken').value = apiToken || '';
});
$('save').addEventListener('click', async () => {
  const siteUrl = $('siteUrl').value.trim().replace(/\/$/, '');
  const apiToken = $('apiToken').value.trim();
  $('msg').textContent = '测试中…';
  try {
    const res = await fetch(siteUrl + '/api/me', { headers: { Authorization: 'Bearer ' + apiToken } });
    const data = await res.json();
    if (!data.authed) throw new Error('Token 不正确');
    await chrome.storage.sync.set({ siteUrl, apiToken });
    $('msg').textContent = '✅ 连接成功，已保存。打开新标签页看看。';
  } catch (e) {
    $('msg').textContent = '❌ ' + e.message;
  }
});
