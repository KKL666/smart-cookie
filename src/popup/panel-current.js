/**
 * Smart Cookie Manager - 当前页面面板
 * 获取当前标签页的 Cookie、保存为集合
 */

async function onRefreshCurrentPage(state) {
  const btn = document.getElementById('btn-refresh-cookies');
  if (btn) { btn.textContent = '⏳ 加载中…'; btn.disabled = true; }

  try {
    const res = await chrome.runtime.sendMessage({ action: 'getCurrentPageCookies' });
    if (btn) { btn.textContent = '\u{1f504} 刷新'; btn.disabled = false; }

    if (!res.success) { showToast(res.error, 'error'); return; }

    state.currentPageData = res.data;
    const { cookies, domain, url } = res.data;

    const elDomain = document.getElementById('current-page-domain');
    const elCount = document.getElementById('current-page-count');
    const elList = document.getElementById('current-cookie-list');
    const elEmpty = document.getElementById('empty-current');
    const btnSave = document.getElementById('btn-save-current');

    if (elDomain) elDomain.textContent = domain || url || '-';
    if (elCount) elCount.textContent = `${cookies.length} 个 Cookie`;

    if (cookies.length === 0) {
      if (elList) elList.innerHTML = '';
      if (elEmpty) elEmpty.classList.remove('hidden');
      if (btnSave) btnSave.disabled = true;
    } else {
      if (elEmpty) elEmpty.classList.add('hidden');
      if (elList) elList.innerHTML = cookies.map(c => renderCookieItem(c)).join('');
      if (btnSave) btnSave.disabled = false;
    }
  } catch (err) {
    if (btn) { btn.textContent = '\u{1f504} 刷新'; btn.disabled = false; }
    showToast('获取当前页面 Cookie 失败', 'error');
  }
}

function onSaveCurrentPage(state) {
  if (!state.currentPageData || state.currentPageData.cookies.length === 0) return;

  const { domain } = state.currentPageData;
  const nameInput = document.getElementById('modal-collection-name');
  const elDomain = document.getElementById('modal-domain');
  const elCount = document.getElementById('modal-count');

  if (nameInput) nameInput.value = `${domain}-${new Date().toLocaleDateString('zh-CN').replace(/\//g, '-')}`;
  if (elDomain) elDomain.textContent = `域名: ${domain}`;
  if (elCount) elCount.textContent = `${state.currentPageData.cookies.length} 个 Cookie`;

  const elTitle = document.getElementById('modal-title');
  if (elTitle) elTitle.textContent = '保存 Cookie 集合';

  showModal();
}

async function onModalSave(state) {
  const nameInput = document.getElementById('modal-collection-name');
  const name = nameInput ? nameInput.value.trim() : '';
  if (!name) { showToast('请输入集合名称', 'error'); return; }

  // 检查是否重名
  const existingRes = await chrome.runtime.sendMessage({ action: 'getCollections' });
  const existing = existingRes.success ? existingRes.data : [];
  const dup = existing.find(c => c.name === name);

  let overwriteId = null;
  if (dup) {
    const ok = confirm(`已存在同名集合"${name}"（${dup.cookieCount} 个 Cookie）。\n\n确定要覆盖吗？`);
    if (!ok) return;
    overwriteId = dup.id;
  }

  const cookies = state.currentPageData.cookies.map(c => {
    const { _raw, ...cookie } = c;
    return cookie;
  });

  try {
    const payload = { name, sourceUrl: state.currentPageData.url, sourceDomain: state.currentPageData.domain, cookies };
    if (overwriteId) payload.id = overwriteId;

    const res = await chrome.runtime.sendMessage({ action: 'saveCollection', payload });
    if (res.success) {
      hideModal();
      showToast(`已保存 "${name}" (${cookies.length} 个 Cookie)`, 'success');
      await loadCollections(state);
    } else {
      showToast('保存失败: ' + res.error, 'error');
    }
  } catch (err) { showToast('保存失败', 'error'); }
}
