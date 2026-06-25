/**
 * Smart Cookie Manager - 设置面板
 * 渲染设置界面、处理用户修改、与 storage-manager 通信
 */

// ========== Render ==========
function renderSettings(settings, stats) {
  const panel = document.getElementById('panel-settings');
  if (!panel) return;

  panel.innerHTML = `
    <div class="settings-section">
      <div class="settings-section-title">导出</div>
      <div class="settings-row">
        <span class="settings-label">默认格式</span>
        <div class="toggle-group" data-key="defaultExportFormat">
          <button class="toggle-option ${settings.defaultExportFormat === 'json' ? 'active' : ''}" data-value="json">JSON</button>
          <button class="toggle-option ${settings.defaultExportFormat === 'netscape' ? 'active' : ''}" data-value="netscape">TXT</button>
        </div>
      </div>
    </div>

    <div class="settings-section">
      <div class="settings-section-title">安全</div>
      <div class="settings-row">
        <span class="settings-label">注入/跳转前确认</span>
        <label class="switch">
          <input type="checkbox" data-key="confirmBeforeInject" ${settings.confirmBeforeInject ? 'checked' : ''}>
          <span class="slider"></span>
        </label>
      </div>
      <div class="settings-row">
        <span class="settings-label">删除集合前确认</span>
        <label class="switch">
          <input type="checkbox" data-key="confirmBeforeDelete" ${settings.confirmBeforeDelete ? 'checked' : ''}>
          <span class="slider"></span>
        </label>
      </div>
      <div class="settings-row">
        <span class="settings-label">自动清理过期 Cookie</span>
        <label class="switch">
          <input type="checkbox" data-key="autoCleanExpired" ${settings.autoCleanExpired ? 'checked' : ''}>
          <span class="slider"></span>
        </label>
      </div>
    </div>

    <div class="settings-section">
      <div class="settings-section-title">外观</div>
      <div class="settings-row">
        <span class="settings-label">主题</span>
        <div class="toggle-group" data-key="theme">
          <button class="toggle-option ${settings.theme === 'auto' ? 'active' : ''}" data-value="auto">跟随系统</button>
          <button class="toggle-option ${settings.theme === 'light' ? 'active' : ''}" data-value="light">亮色</button>
          <button class="toggle-option ${settings.theme === 'dark' ? 'active' : ''}" data-value="dark">暗色</button>
        </div>
      </div>
    </div>

    <div class="settings-section">
      <div class="settings-section-title">存储</div>
      <div class="settings-row settings-stats">
        <span>${stats.collectionCount} 个集合 · ${stats.totalCookies} 个 Cookie</span>
      </div>
    </div>
  `;
}

// ========== Events ==========
function bindSettingsEvents() {
  const panel = document.getElementById('panel-settings');
  if (!panel) return;

  // Toggle switches
  panel.querySelectorAll('input[type="checkbox"][data-key]').forEach(cb => {
    cb.addEventListener('change', async () => {
      const key = cb.dataset.key;
      const value = cb.checked;
      await saveSetting(key, value);
    });
  });

  // Toggle groups (format, theme)
  panel.querySelectorAll('.toggle-group[data-key]').forEach(group => {
    group.addEventListener('click', async (e) => {
      const btn = e.target.closest('.toggle-option');
      if (!btn) return;

      const key = group.dataset.key;
      const value = btn.dataset.value;

      // Update UI
      group.querySelectorAll('.toggle-option').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      await saveSetting(key, value);

      // 主题立即生效
      if (key === 'theme') applyTheme(value);
    });
  });
}

async function saveSetting(key, value) {
  try {
    const res = await chrome.runtime.sendMessage({
      action: 'updateSettings',
      payload: { [key]: value }
    });
    if (!res.success) {
      showToast('保存设置失败', 'error');
    }
  } catch (err) {
    console.error('saveSetting error:', err);
  }
}

// ========== Theme ==========
function applyTheme(theme) {
  if (theme === 'auto') {
    document.body.removeAttribute('data-theme');
  } else {
    document.body.setAttribute('data-theme', theme);
  }
}

function initTheme(settings) {
  if (settings.theme && settings.theme !== 'auto') {
    document.body.setAttribute('data-theme', settings.theme);
  }
}
