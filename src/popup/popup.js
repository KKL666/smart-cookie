/**
 * Smart Cookie Manager - Popup 入口
 * 负责：初始化、事件绑定、面板切换、状态管理
 * 具体面板逻辑分散在 panel-*.js 中
 */

// ========== State ==========
const state = {
  currentPanel: 'collections',
  currentDetailId: null,
  currentPageData: null,
  searchQuery: '',
  collections: [],
  selectMode: false,
  selectedIds: new Set(),
  settings: {
    defaultExportFormat: 'json',
    confirmBeforeInject: true,
    confirmBeforeDelete: true,
    autoCleanExpired: true,
    theme: 'auto'
  }
};

// ========== Initialization ==========
document.addEventListener('DOMContentLoaded', async () => {
  await loadSettings();
  initTheme(state.settings);
  bindEvents();
  await loadCollections(state);
});

async function loadSettings() {
  try {
    const res = await chrome.runtime.sendMessage({ action: 'getSettings' });
    if (res.success) {
      Object.assign(state.settings, res.data);
    }
  } catch (err) {
    console.error('loadSettings error:', err);
  }
}

// ========== Event Binding ==========
function bindEvents() {
  // Tab switching
  document.getElementById('tab-collections').addEventListener('click', () => switchPanel('collections', state));
  document.getElementById('tab-current-page').addEventListener('click', () => switchPanel('current-page', state));

  // Back button
  document.getElementById('btn-back').addEventListener('click', () => switchPanel('collections', state));
  document.getElementById('btn-settings-back').addEventListener('click', () => switchPanel('collections', state));

  // Search
  const searchInput = document.getElementById('search-input');
  const btnClearSearch = document.getElementById('btn-clear-search');
  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim();
    btnClearSearch.classList.toggle('hidden', q.length === 0);
    onSearch(q, state);
  });
  btnClearSearch.addEventListener('click', () => {
    searchInput.value = '';
    btnClearSearch.classList.add('hidden');
    onSearch('', state);
    searchInput.focus();
  });

  // Header actions
  document.getElementById('btn-export-all').addEventListener('click', onExportAll);
  document.getElementById('btn-import').addEventListener('click', () => {
    document.getElementById('file-input').click();
  });
  document.getElementById('btn-toggle-select').addEventListener('click', () => toggleSelectMode(state));
  document.getElementById('btn-settings').addEventListener('click', () => switchPanel('settings', state));

  // Current page
  document.getElementById('btn-refresh-cookies').addEventListener('click', () => onRefreshCurrentPage(state));
  document.getElementById('btn-save-current').addEventListener('click', () => onSaveCurrentPage(state));

  // Detail actions
  document.getElementById('btn-inject-all').addEventListener('click', () => onInjectCollection(state, state.settings));
  document.getElementById('btn-jump-inject').addEventListener('click', () => onJumpInjectCollection(state, state.settings));
  document.getElementById('btn-export-collection').addEventListener('click', () => onExportCollection(state));
  document.getElementById('btn-delete-collection').addEventListener('click', () => onDeleteCollection(state, state.settings));

  // Modal
  document.getElementById('btn-modal-cancel').addEventListener('click', hideModal);
  document.getElementById('btn-modal-save').addEventListener('click', () => onModalSave(state));
  document.getElementById('modal-overlay').addEventListener('click', (e) => {
    if (e.target === document.getElementById('modal-overlay')) hideModal();
  });

  // File import
  document.getElementById('file-input').addEventListener('change', (e) => onFileSelected(e, state));

  // Batch actions bar
  document.getElementById('batch-select-all-cb').addEventListener('change', () => toggleSelectAll(state));
  document.getElementById('btn-batch-cancel').addEventListener('click', () => exitSelectMode(state));
  document.getElementById('btn-batch-export-json').addEventListener('click', () => onBatchExportJson(state));
  document.getElementById('btn-batch-export-netscape').addEventListener('click', () => onBatchExportNetscape(state));
  document.getElementById('btn-batch-delete').addEventListener('click', () => onBatchDelete(state, state.settings));
}

// ========== Panel Switching ==========
async function switchPanel(panel, state) {
  // 离开集合面板时退出多选模式
  if (state.selectMode && panel !== 'collections') {
    exitSelectMode(state);
  }

  state.currentPanel = panel;

  // 更新 tab 状态
  document.getElementById('tab-collections').classList.toggle('active', panel === 'collections' || panel === 'detail');
  document.getElementById('tab-current-page').classList.toggle('active', panel === 'current-page');

  // 面板显示
  document.getElementById('panel-collections').classList.toggle('hidden', panel !== 'collections');
  document.getElementById('panel-current-page').classList.toggle('hidden', panel !== 'current-page');
  document.getElementById('panel-detail').classList.toggle('hidden', panel !== 'detail');
  document.getElementById('panel-settings').classList.toggle('hidden', panel !== 'settings');

  if (panel === 'current-page') {
    await onRefreshCurrentPage(state);
  } else if (panel === 'collections') {
    state.currentDetailId = null;
    await loadCollections(state);
  } else if (panel === 'settings') {
    loadSettingsPanel(state);
  }
}

// ========== Settings Panel ==========
async function loadSettingsPanel(state) {
  await loadSettings();
  const data = await chrome.runtime.sendMessage({ action: 'getCollections' });
  const totalCookies = data.success ? data.data.reduce((s, c) => s + c.cookieCount, 0) : 0;
  renderSettings(state.settings, { collectionCount: data.success ? data.data.length : 0, totalCookies });
  bindSettingsEvents();
}

// ========== Jump & Inject（共享：列表卡片 + 详情按钮） ==========
async function onJumpAndInject(id, state, settings) {
  if (settings && settings.confirmBeforeInject !== false) {
    if (!confirm('🚀 一键跳转并登录\n\n将在后台注入 Cookie 后自动打开来源网站。\n\n确定继续吗？')) return;
  } else if (!settings) {
    if (!confirm('🚀 一键跳转并登录\n\n确定继续吗？')) return;
  }

  showProgress(0, 1);
  document.getElementById('progress-text').textContent = '正在注入 Cookie…';

  try {
    const res = await chrome.runtime.sendMessage({ action: 'jumpAndInject', payload: { collectionId: id } });
    hideProgress();
    if (res.success) {
      const { success, failed, skipped } = res.data.injection;
      let msg = `注入 ${success} 个成功`;
      if (skipped > 0) msg += `, ${skipped} 个跳过`;
      if (failed > 0) msg += `, ${failed} 个失败`;
      if (res.data.navigation) msg += ' | ✅ 已打开新标签页';
      showToast(msg, failed > 0 ? 'error' : 'success');
    } else {
      showToast('操作失败: ' + res.error, 'error');
    }
  } catch (err) { hideProgress(); showToast('操作失败', 'error'); }
}

// ========== Export All ==========
async function onExportAll() {
  if (!confirm('将导出所有 Cookie 集合为 JSON 文件。\n\n导出的文件包含所有 Cookie 的明文值，请妥善保管！')) return;
  try {
    const res = await chrome.runtime.sendMessage({ action: 'exportToJson', payload: {} });
    if (res.success) showToast(`已导出 ${res.data.exportedCount} 个集合`, 'success');
    else showToast('导出失败: ' + res.error, 'error');
  } catch (err) { showToast('导出失败', 'error'); }
}

// ========== Batch Export JSON ==========
async function onBatchExportJson(state) {
  if (state.selectedIds.size === 0) return;
  if (!confirm(`将导出 ${state.selectedIds.size} 个选中的集合为 JSON 文件。\n\n确定继续吗？`)) return;
  try {
    const res = await chrome.runtime.sendMessage({
      action: 'exportToJson',
      payload: { collectionIds: [...state.selectedIds] }
    });
    if (res.success) {
      showToast(`已导出 ${res.data.exportedCount} 个集合`, 'success');
      exitSelectMode(state);
    } else {
      showToast('导出失败: ' + res.error, 'error');
    }
  } catch (err) { showToast('导出失败', 'error'); }
}

// ========== Batch Export Netscape ==========
async function onBatchExportNetscape(state) {
  if (state.selectedIds.size === 0) return;
  try {
    const res = await chrome.runtime.sendMessage({
      action: 'exportToNetscape',
      payload: { collectionIds: [...state.selectedIds] }
    });
    if (res.success) {
      showToast(`已导出 ${res.data.exportedCount} 个 Cookie (Netscape 格式)`, 'success');
      exitSelectMode(state);
    } else {
      showToast('导出失败: ' + res.error, 'error');
    }
  } catch (err) { showToast('导出失败', 'error'); }
}

// ========== Batch Delete ==========
async function onBatchDelete(state, settings) {
  if (state.selectedIds.size === 0) return;
  if (settings.confirmBeforeDelete !== false) {
    if (!confirm(`确定要删除 ${state.selectedIds.size} 个选中的集合吗？\n\n此操作不可恢复。`)) return;
  }
  const deletedCount = state.selectedIds.size;
  try {
    const res = await chrome.runtime.sendMessage({
      action: 'deleteCollections',
      payload: { ids: [...state.selectedIds] }
    });
    if (res.success) {
      showToast(`已删除 ${deletedCount} 个集合`, 'success');
      exitSelectMode(state);
      await loadCollections(state);
    } else {
      showToast('删除失败: ' + res.error, 'error');
    }
  } catch (err) { showToast('删除失败', 'error'); }
}

// ========== File Import ==========
async function onFileSelected(e, state) {
  const file = e.target.files[0];
  if (!file) return;

  const isJson = file.name.toLowerCase().endsWith('.json');

  try {
    const text = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('文件读取失败'));
      reader.readAsText(file);
    });

    // 轻量提取名称，检查重名冲突
    const importedNames = extractImportNames(text, file.name);
    const existingRes = await chrome.runtime.sendMessage({ action: 'getCollections' });
    const existing = existingRes.success ? existingRes.data : [];

    const conflicts = [];
    for (const imp of importedNames) {
      const match = existing.find(c => c.name === imp.name);
      if (match) {
        conflicts.push({
          name: imp.name,
          existingId: match.id,
          existingCount: match.cookieCount,
          importedCount: imp.importedCount
        });
      }
    }

    const doImport = (overwriteByName) => {
      const payload = { raw: text };
      if (overwriteByName && Object.keys(overwriteByName).length > 0) {
        payload.overwriteByName = overwriteByName;
      }
      return chrome.runtime.sendMessage({
        action: isJson ? 'importJson' : 'importNetscape',
        payload
      });
    };

    if (conflicts.length > 0) {
      showConflictModal(conflicts, async (result) => {
        if (result.action === 'cancel') { e.target.value = ''; return; }

        try {
          const overwriteByName = {};
          if (result.action === 'overwrite') {
            for (const name of result.names) {
              const c = conflicts.find(x => x.name === name);
              if (c) overwriteByName[name] = c.existingId;
            }
          }
          // skip: overwriteByName 为空，不覆盖任何重名集合

          const res = await doImport(overwriteByName);
          if (res.success) {
            showToast(`导入成功: ${res.data.importedCount} 个集合, ${res.data.totalCookies} 个 Cookie`, 'success');
            await loadCollections(state);
          } else {
            showToast('导入失败: ' + res.error, 'error');
          }
        } catch (err) { showToast('导入失败: ' + err.message, 'error'); }

        e.target.value = '';
      });
    } else {
      // 无冲突，直接导入
      const res = await doImport();
      if (res.success) {
        showToast(`导入成功: ${res.data.importedCount} 个集合, ${res.data.totalCookies} 个 Cookie`, 'success');
        await loadCollections(state);
      } else {
        showToast('导入失败: ' + res.error, 'error');
      }
      e.target.value = '';
    }
  } catch (err) {
    showToast('导入失败: ' + err.message, 'error');
    e.target.value = '';
  }
}
