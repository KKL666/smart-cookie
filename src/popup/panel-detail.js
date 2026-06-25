/**
 * Smart Cookie Manager - 集合详情面板
 * 查看集合中的 Cookie 详情、注入、一键跳转、导出、删除
 */

// ========== Open Detail ==========
async function openDetail(id, state) {
  try {
    const res = await chrome.runtime.sendMessage({ action: 'getCollection', payload: { id } });
    if (!res.success) { showToast(res.error, 'error'); return; }

    const col = res.data;
    state.currentDetailId = id;
    state.currentPanel = 'detail';

    const elName = document.getElementById('detail-name');
    const elMeta = document.getElementById('detail-meta');
    const btnRename = document.getElementById('btn-rename');
    if (elName) elName.textContent = col.name;
    if (btnRename) {
      btnRename.onclick = () => onRenameCollection(state);
    }
    if (elMeta) {
      const domain = col.sourceDomain || '-';
      const count = col.cookies ? col.cookies.length : 0;
      elMeta.textContent = `${domain} · ${count} 个 Cookie · ${formatDateShort(col.updatedAt)}`;
    }

    _renderDetailCookieList(col.cookies || []);

    // 面板切换
    _switchToDetail();
  } catch (err) {
    showToast('获取集合详情失败', 'error');
  }
}

function _renderDetailCookieList(cookies) {
  const list = document.getElementById('detail-cookie-list');
  if (!list) return;
  if (cookies.length === 0) {
    list.innerHTML = '<div class="empty-state"><p>暂无 Cookie</p></div>';
    return;
  }
  list.innerHTML = cookies.map(c => renderCookieItem(c)).join('');
}

function _switchToDetail() {
  document.getElementById('panel-collections').classList.add('hidden');
  document.getElementById('panel-current-page').classList.add('hidden');
  document.getElementById('panel-settings').classList.add('hidden');
  document.getElementById('panel-detail').classList.remove('hidden');
  // 更新 tab 状态
  document.getElementById('tab-collections').classList.add('active');
  document.getElementById('tab-current-page').classList.remove('active');
}

// ========== Inject ==========
async function onInjectCollection(state, settings) {
  if (!state.currentDetailId) return;
  if (settings.confirmBeforeInject !== false) {
    if (!confirm('将把这个集合中的所有 Cookie 注入到浏览器。\n\n确定继续吗？')) return;
  }

  showProgress(0, 1);
  try {
    const res = await chrome.runtime.sendMessage({ action: 'injectCookies', payload: { collectionId: state.currentDetailId } });
    hideProgress();
    if (res.success) {
      const { success, failed, skipped } = res.data;
      let msg = `注入完成: ${success} 成功`;
      if (skipped > 0) msg += `, ${skipped} 跳过`;
      if (failed > 0) msg += `, ${failed} 失败`;
      showToast(msg, failed > 0 ? 'error' : 'success');
    } else {
      showToast('注入失败: ' + res.error, 'error');
    }
  } catch (err) { hideProgress(); showToast('注入失败', 'error'); }
}

async function onJumpInjectCollection(state, settings) {
  if (!state.currentDetailId) return;
  await onJumpAndInject(state.currentDetailId, state, settings);
}

async function onExportCollection(state) {
  if (!state.currentDetailId) return;
  try {
    const res = await chrome.runtime.sendMessage({ action: 'exportToJson', payload: { collectionIds: [state.currentDetailId] } });
    if (res.success) showToast('导出成功', 'success');
    else showToast('导出失败: ' + res.error, 'error');
  } catch (err) { showToast('导出失败', 'error'); }
}

// ========== Rename ==========
async function onRenameCollection(state) {
  if (!state.currentDetailId) return;

  const elName = document.getElementById('detail-name');
  const currentName = elName ? elName.textContent : '';

  const newName = prompt('修改集合名称', currentName);
  if (!newName || newName.trim() === '') {
    if (newName !== null) showToast('名称不能为空', 'error');
    return;
  }
  const trimmed = newName.trim();
  if (trimmed === currentName) return;

  try {
    const res = await chrome.runtime.sendMessage({
      action: 'updateCollectionName',
      payload: { id: state.currentDetailId, name: trimmed }
    });
    if (res.success) {
      if (elName) elName.textContent = trimmed;
      // 同步更新 state.collections 中的名称
      const col = state.collections.find(c => c.id === state.currentDetailId);
      if (col) col.name = trimmed;
      showToast('名称已更新', 'success');
    } else {
      showToast('修改失败: ' + res.error, 'error');
    }
  } catch (err) { showToast('修改失败', 'error'); }
}

async function onDeleteCollection(state, settings) {
  if (!state.currentDetailId) return;
  if (settings.confirmBeforeDelete !== false) {
    if (!confirm('确定要删除这个 Cookie 集合吗？此操作不可恢复。')) return;
  }
  try {
    const res = await chrome.runtime.sendMessage({ action: 'deleteCollection', payload: { id: state.currentDetailId } });
    if (res.success) {
      showToast('已删除集合', 'success');
      switchPanel('collections', state);
      await loadCollections(state);
    } else {
      showToast('删除失败: ' + res.error, 'error');
    }
  } catch (err) { showToast('删除失败', 'error'); }
}
