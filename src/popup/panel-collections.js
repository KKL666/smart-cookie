/**
 * Smart Cookie Manager - 集合列表面板
 * 渲染保存的 Cookie 集合列表、处理搜索、多选批量操作
 */

// ========== Load ==========
async function loadCollections(state) {
  try {
    const res = await chrome.runtime.sendMessage({ action: 'getCollections' });
    if (res.success) {
      state.collections = res.data;
      renderCollectionList(state);
    } else {
      showToast('加载集合失败: ' + res.error, 'error');
    }
  } catch (err) {
    showToast('无法连接到后台服务', 'error');
    console.error(err);
  }
}

// ========== Render ==========
function renderCollectionList(state) {
  const list = document.getElementById('collection-list');
  const empty = document.getElementById('empty-collections');
  if (!list) return;

  const collections = state.collections;

  if (collections.length === 0) {
    list.innerHTML = '';
    list.classList.remove('select-mode');
    if (empty) empty.classList.remove('hidden');
    return;
  }

  if (empty) empty.classList.add('hidden');

  // Apply select-mode class to container (controls checkbox visibility via CSS)
  list.classList.toggle('select-mode', !!state.selectMode);

  list.innerHTML = collections.map(c => {
    const checked = state.selectedIds && state.selectedIds.has(c.id) ? 'checked' : '';
    return `
      <div class="collection-card" data-id="${escHtml(c.id)}">
        <div class="card-top">
          <label class="card-checkbox">
            <input type="checkbox" class="select-cb" data-id="${escHtml(c.id)}" ${checked}>
            <span class="checkmark"></span>
          </label>
          <div class="card-info">
            <div class="card-name">${escHtml(c.name)}</div>
            <div class="card-meta">
              <span>&#x1f310; ${escHtml(c.sourceDomain || '-')}</span>
              <span>&#x1f36a; ${c.cookieCount} 个</span>
              <span>&#x1f4c5; ${formatDateShort(c.updatedAt)}</span>
            </div>
          </div>
          <button class="btn-card-jump" data-id="${escHtml(c.id)}" title="一键跳转并登录">&#x1f517;</button>
        </div>
      </div>
    `;
  }).join('');

  // 卡片点击：select mode 下切换 checkbox，否则打开详情
  list.querySelectorAll('.collection-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.btn-card-jump')) return;
      if (e.target.closest('.card-checkbox')) return;
      if (state.selectMode) {
        const cb = card.querySelector('.select-cb');
        if (cb) {
          cb.checked = !cb.checked;
          toggleCollectionSelection(card.dataset.id, state);
        }
        return;
      }
      openDetail(card.dataset.id, state);
    });
  });

  // Checkbox change 事件
  list.querySelectorAll('.select-cb').forEach(cb => {
    cb.addEventListener('change', (e) => {
      e.stopPropagation();
      toggleCollectionSelection(cb.dataset.id, state);
    });
  });

  // 跳转按钮
  list.querySelectorAll('.btn-card-jump').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onJumpAndInject(btn.dataset.id, state);
    });
  });

  // 更新批量操作栏
  if (state.selectMode) {
    updateBatchBar(state);
  }
}

// ========== Search ==========
const _debouncedSearch = debounceAsync(async (query, state) => {
  try {
    const res = await chrome.runtime.sendMessage({ action: 'search', payload: { query } });
    if (res.success) {
      state.collections = res.data;
      renderCollectionList(state);
      if (state.selectMode) updateBatchBar(state);
    }
  } catch (err) {
    console.error('Search error:', err);
  }
}, 300);

function onSearch(query, state) {
  state.searchQuery = query;
  _debouncedSearch(query, state);
}

// ========== Select Mode ==========

/**
 * 开关多选模式
 */
function toggleSelectMode(state) {
  state.selectMode = !state.selectMode;

  if (!state.selectMode) {
    state.selectedIds.clear();
  }

  // Header 按钮状态
  const btn = document.getElementById('btn-toggle-select');
  if (btn) btn.classList.toggle('active', state.selectMode);

  // 批量操作栏
  const bar = document.getElementById('batch-actions-bar');
  if (bar) bar.classList.toggle('hidden', !state.selectMode);

  // 重新渲染以反映 checkbox 状态
  renderCollectionList(state);
}

/**
 * 切换单个集合的选中状态
 */
function toggleCollectionSelection(id, state) {
  if (state.selectedIds.has(id)) {
    state.selectedIds.delete(id);
  } else {
    state.selectedIds.add(id);
  }
  updateBatchBar(state);
}

/**
 * 全选 / 取消全选当前可见集合
 */
function toggleSelectAll(state) {
  const allVisibleSelected = state.collections.length > 0 &&
    state.collections.every(c => state.selectedIds.has(c.id));

  if (allVisibleSelected) {
    state.collections.forEach(c => state.selectedIds.delete(c.id));
  } else {
    state.collections.forEach(c => state.selectedIds.add(c.id));
  }

  renderCollectionList(state);
  updateBatchBar(state);
}

/**
 * 更新批量操作栏：计数、全选 checkbox、按钮状态
 */
function updateBatchBar(state) {
  const visibleIds = state.collections.map(c => c.id);
  const selectedVisible = visibleIds.filter(id => state.selectedIds.has(id));
  const count = selectedVisible.length;
  const total = visibleIds.length;

  const countEl = document.getElementById('batch-selected-count');
  if (countEl) countEl.textContent = `已选 ${count} 项`;

  const selectAllCb = document.getElementById('batch-select-all-cb');
  if (selectAllCb) {
    selectAllCb.checked = count === total && total > 0;
    selectAllCb.indeterminate = count > 0 && count < total;
  }

  const hasSelection = count > 0;
  const btnJson = document.getElementById('btn-batch-export-json');
  const btnTxt = document.getElementById('btn-batch-export-netscape');
  const btnDel = document.getElementById('btn-batch-delete');
  if (btnJson) btnJson.disabled = !hasSelection;
  if (btnTxt) btnTxt.disabled = !hasSelection;
  if (btnDel) btnDel.disabled = !hasSelection;
}

/**
 * 退出多选模式
 */
function exitSelectMode(state) {
  state.selectMode = false;
  state.selectedIds.clear();

  const btn = document.getElementById('btn-toggle-select');
  if (btn) btn.classList.remove('active');

  const list = document.getElementById('collection-list');
  if (list) list.classList.remove('select-mode');

  const bar = document.getElementById('batch-actions-bar');
  if (bar) bar.classList.add('hidden');

  renderCollectionList(state);
}
