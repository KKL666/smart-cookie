/**
 * Smart Cookie Manager - UI 工具函数
 * 所有 popup 面板共享的 UI 工具：Toast、Modal、Progress、格式化
 * 通过全局函数调用，被 popup.js 和各 panel-*.js 使用
 */

// ========== Toast ==========
let _toastTimer = null;

function showToast(message, type = '') {
  const toast = document.getElementById('toast');
  if (!toast) return;

  if (_toastTimer) clearTimeout(_toastTimer);

  toast.textContent = message;
  toast.className = type; // 'success' | 'error' | ''
  toast.classList.remove('hidden');

  _toastTimer = setTimeout(() => {
    toast.classList.add('hidden');
    toast.className = 'hidden';
  }, 2500);
}

// ========== Modal ==========
function showModal() {
  const overlay = document.getElementById('modal-overlay');
  const input = document.getElementById('modal-collection-name');
  if (overlay) overlay.classList.remove('hidden');
  if (input) { input.focus(); input.select(); }
}

function hideModal() {
  const overlay = document.getElementById('modal-overlay');
  if (overlay) overlay.classList.add('hidden');
}

// ========== Progress ==========
function showProgress(done, total) {
  const overlay = document.getElementById('progress-overlay');
  const bar = document.getElementById('progress-bar-fill');
  const text = document.getElementById('progress-text');
  if (overlay) overlay.classList.remove('hidden');
  if (bar) bar.style.width = (total > 0 ? Math.round((done / total) * 100) : 0) + '%';
  if (text) text.textContent = `${done} / ${total}`;
}

function hideProgress() {
  const overlay = document.getElementById('progress-overlay');
  const bar = document.getElementById('progress-bar-fill');
  if (overlay) overlay.classList.add('hidden');
  if (bar) bar.style.width = '0%';
}

// ========== Formatting ==========
function escHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatDateShort(isoString) {
  if (!isoString) return '-';
  const d = new Date(isoString);
  const now = new Date();
  const diff = now - d;
  const day = 24 * 60 * 60 * 1000;

  if (diff < day) return '今天';
  if (diff < 2 * day) return '昨天';
  if (diff < 7 * day) return `${Math.floor(diff / day)} 天前`;

  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day2 = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day2}`;
}

function debounceAsync(fn, ms) {
  let timer = null;
  return function (...args) {
    return new Promise((resolve) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(async () => {
        const result = await fn.apply(this, args);
        resolve(result);
      }, ms);
    });
  };
}

// ========== Conflict Modal ==========
let _modalOriginalHTML = null;

/**
 * 显示导入冲突弹窗
 * @param {Array} conflicts - [{ name, existingId, existingCount, importedCount }]
 * @param {Function} onResolve - 回调，接收 { action: 'overwrite'|'skip'|'cancel', names?: string[] }
 */
function showConflictModal(conflicts, onResolve) {
  const overlay = document.getElementById('modal-overlay');
  const box = document.getElementById('modal-box');
  if (!overlay || !box) return;

  // 保存原始内容
  if (!_modalOriginalHTML) {
    _modalOriginalHTML = box.innerHTML;
  }

  const itemsHTML = conflicts.map(c => `
    <div class="conflict-item">
      <input type="checkbox" class="conflict-cb" data-name="${escHtml(c.name)}" checked>
      <div class="conflict-info">
        <div class="conflict-name">${escHtml(c.name)}</div>
        <div class="conflict-detail">
          已有 ${c.existingCount} 个 Cookie，导入 ${c.importedCount} 个
        </div>
      </div>
    </div>
  `).join('');

  box.innerHTML = `
    <h3 id="modal-title">检测到 ${conflicts.length} 个同名集合冲突</h3>
    <div id="modal-body">
      <div id="conflict-list">${itemsHTML}</div>
    </div>
    <div id="modal-footer" style="gap: 6px;">
      <button id="btn-conflict-overwrite" class="btn-primary">全部覆盖</button>
      <button id="btn-conflict-skip" class="btn-secondary">跳过重名</button>
      <button id="btn-conflict-cancel" class="btn-secondary">取消</button>
    </div>
  `;

  overlay.classList.remove('hidden');

  // 绑定事件
  document.getElementById('btn-conflict-overwrite').addEventListener('click', () => {
    const checked = [...box.querySelectorAll('.conflict-cb:checked')].map(cb => cb.dataset.name);
    restoreModal();
    if (onResolve) onResolve({ action: 'overwrite', names: checked });
  });

  document.getElementById('btn-conflict-skip').addEventListener('click', () => {
    restoreModal();
    if (onResolve) onResolve({ action: 'skip' });
  });

  document.getElementById('btn-conflict-cancel').addEventListener('click', () => {
    restoreModal();
    if (onResolve) onResolve({ action: 'cancel' });
  });

  // 点击遮罩取消
  overlay.onclick = (e) => {
    if (e.target === overlay) {
      restoreModal();
      if (onResolve) onResolve({ action: 'cancel' });
    }
  };
}

function restoreModal() {
  const overlay = document.getElementById('modal-overlay');
  const box = document.getElementById('modal-box');
  if (overlay) overlay.classList.add('hidden');
  if (box && _modalOriginalHTML) {
    box.innerHTML = _modalOriginalHTML;
    _modalOriginalHTML = null;
  }
  // 恢复 overlay 的点击事件（hideModal 逻辑）
  if (overlay) {
    overlay.onclick = (e) => {
      if (e.target === overlay) hideModal();
    };
  }
}

// ========== Import Name Extraction ==========

/**
 * 从导入文件内容中轻量提取集合名称（不完整解析）
 * @param {string} raw - 文件原始文本
 * @param {string} filename - 文件名
 * @returns {Array} [{ name, importedCount }]
 */
function extractImportNames(raw, filename) {
  const isJson = filename.toLowerCase().endsWith('.json');

  if (isJson) {
    try {
      const obj = JSON.parse(raw);
      if (obj.collections && Array.isArray(obj.collections)) {
        return obj.collections.map(c => ({
          name: c.name || '未命名',
          importedCount: c.cookies ? c.cookies.length : (c.cookieCount || 0)
        }));
      } else if (obj.cookies && Array.isArray(obj.cookies)) {
        return [{ name: obj.name || '未命名', importedCount: obj.cookies.length }];
      } else if (Array.isArray(obj)) {
        // Cookie 数组：统计有效 cookie 数量
        const valid = obj.filter(c => c && c.name);
        return [{ name: '导入-未知', importedCount: valid.length }];
      }
    } catch (e) {
      return [];
    }
  } else {
    // Netscape：提取第一个有效行的 domain
    const lines = raw.split('\n').filter(l => l.trim() && !l.startsWith('#'));
    const cookieCount = lines.length;
    if (lines.length > 0) {
      const parts = lines[0].split('\t');
      const domain = (parts[0] || '').replace(/^\./, '') || '未知';
      const dateStr = new Date().toLocaleDateString('zh-CN').replace(/\//g, '-');
      return [{ name: `导入-Netscape-${domain}-${dateStr}`, importedCount: cookieCount }];
    }
    return [];
  }
}

// ========== Rendering ==========
function renderCookieItem(c) {
  const badges = [];
  if (c.secure) badges.push('<span class="badge badge-secure">&#x1f512;</span>');
  if (c.httpOnly) badges.push('<span class="badge badge-httponly">&#x1f512;&#x2b24;</span>');
  if (c.sameSite && c.sameSite !== 'unspecified') {
    badges.push(`<span class="badge badge-samesite">${escHtml(c.sameSite)}</span>`);
  }
  const expired = c.expirationDate && c.expirationDate * 1000 < Date.now();
  if (expired) badges.push('<span class="badge badge-expired">过期</span>');

  return `
    <div class="cookie-item">
      <span class="cookie-name">${escHtml(c.name)}</span>
      <span class="cookie-value">${escHtml(c.value)}</span>
      <span class="cookie-badges">${badges.join('')}</span>
    </div>
  `;
}
