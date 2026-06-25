/**
 * Smart Cookie Manager - Cookie 操作模块
 * 封装 chrome.cookies API 的常用操作：
 * - 获取 Cookie（按 URL / Domain）
 * - 设置 Cookie（单个 / 批量，含正确的 URL 构造）
 * - 删除 Cookie
 */

import { buildCookieUrl } from './domain-matcher.js';
import { isExpired } from './utils.js';
import * as StorageManager from './storage-manager.js';

/**
 * 获取指定 URL 的所有 Cookie
 * @param {string} url - 目标 URL
 * @returns {Promise<Array>} Cookie 对象数组
 */
export async function getCookiesForUrl(url) {
  try {
    return await chrome.cookies.getAll({ url });
  } catch (err) {
    console.error('[SmartCookie] getCookiesForUrl error:', err);
    return [];
  }
}

/**
 * 获取指定域名的所有 Cookie
 * @param {string} domain - 域名（如 ".zhihu.com"）
 * @returns {Promise<Array>} Cookie 对象数组
 */
export async function getAllCookiesForDomain(domain) {
  try {
    return await chrome.cookies.getAll({ domain });
  } catch (err) {
    console.error('[SmartCookie] getAllCookiesForDomain error:', err);
    return [];
  }
}

/**
 * 获取当前活动标签页的所有 Cookie
 * @returns {Promise<{cookies: Array, url: string, domain: string, title: string}>}
 */
export async function getCurrentPageCookies() {
  try {
    // 查询当前活动标签页
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url) {
      throw new Error('无法获取当前标签页信息');
    }

    const url = tab.url;
    const cookies = await chrome.cookies.getAll({ url });

    // 提取域名
    let domain = '';
    try {
      domain = new URL(url).hostname;
    } catch (e) {
      domain = url;
    }

    return {
      cookies: cookies.map(formatCookieForDisplay),
      url,
      domain,
      title: tab.title || domain
    };
  } catch (err) {
    console.error('[SmartCookie] getCurrentPageCookies error:', err);
    throw err;
  }
}

/**
 * 设置单个 Cookie（注入浏览器）
 * 会根据 Cookie 的属性构造正确的 URL 并调用 chrome.cookies.set()
 *
 * @param {Object} cookie - Cookie 对象
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export async function setCookie(cookie) {
  try {
    // 跳过已过期的 Cookie
    if (isExpired(cookie)) {
      return { success: false, error: 'Cookie 已过期' };
    }

    const url = buildCookieUrl(cookie);

    const details = {
      url,
      name: cookie.name,
      value: cookie.value,
      domain: cookie.domain,
      path: cookie.path || '/',
      secure: cookie.secure || false,
      httpOnly: cookie.httpOnly || false,
      sameSite: cookie.sameSite || 'lax'
    };

    // 仅当有 expirationDate 时才设置（否则作为 Session Cookie）
    if (cookie.expirationDate) {
      details.expirationDate = cookie.expirationDate;
    }

    await chrome.cookies.set(details);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * 批量设置 Cookie（按顺序逐个注入，控制速率）
 *
 * @param {Array} cookies - Cookie 对象数组
 * @param {Function} onProgress - 进度回调 (done: number, total: number)
 * @returns {Promise<{success: number, failed: number, skipped: number, details: Array}>}
 */
export async function setCookiesBulk(cookies, onProgress) {
  const results = {
    success: 0,
    failed: 0,
    skipped: 0,
    details: [] // [{name, status: 'success'|'failed'|'skipped', reason?}]
  };

  const total = cookies.length;

  for (let i = 0; i < cookies.length; i++) {
    const c = cookies[i];

    // 跳过过期 Cookie
    if (isExpired(c)) {
      results.skipped++;
      results.details.push({ name: c.name, domain: c.domain, status: 'skipped', reason: 'expired' });
      if (onProgress) onProgress(i + 1, total);
      continue;
    }

    const result = await setCookie(c);
    if (result.success) {
      results.success++;
      results.details.push({ name: c.name, domain: c.domain, status: 'success' });
    } else {
      results.failed++;
      results.details.push({
        name: c.name,
        domain: c.domain,
        status: 'failed',
        reason: result.error
      });
    }

    if (onProgress) onProgress(i + 1, total);

    // 每次写入间隔 50ms，避免浏览器 Cookie 存储压力过大
    if (i < cookies.length - 1) {
      await new Promise(r => setTimeout(r, 50));
    }
  }

  return results;
}

/**
 * 删除浏览器中指定的 Cookie
 * @param {Object} cookie - 含 name 和 url 或 domain 信息
 * @returns {Promise<boolean>} 是否删除成功
 */
export async function removeCookie(cookie) {
  try {
    const url = cookie.url || buildCookieUrl(cookie);
    await chrome.cookies.remove({ url, name: cookie.name });
    return true;
  } catch (err) {
    console.error('[SmartCookie] removeCookie error:', err);
    return false;
  }
}

/**
 * 一键跳转并注入（Jump & Inject）
 * 核心流程：
 * 1. 从存储中加载集合的 Cookie 数据
 * 2. 批量注入 Cookie 到浏览器
 * 3. 注入完成后打开新标签页跳转到 sourceUrl
 * 4. 若 sourceUrl 为空，则只注入不跳转
 *
 * @param {string} collectionId - 集合 ID
 * @param {Function} onProgress - 注入进度回调 (done: number, total: number, phase: string)
 * @returns {Promise<{success: boolean, data?: Object, error?: string}>}
 */
export async function jumpAndInject(collectionId, onProgress) {
  try {
    // Phase 1: 加载集合
    if (onProgress) onProgress(0, 1, 'loading');
    const collection = await StorageManager.getCollection(collectionId);
    if (!collection) {
      return { success: false, error: '集合不存在' };
    }
    if (!collection.cookies || collection.cookies.length === 0) {
      return { success: false, error: '集合中没有 Cookie' };
    }

    const sourceUrl = collection.sourceUrl || '';

    // Phase 2: 批量注入 Cookie
    if (onProgress) onProgress(0, collection.cookies.length, 'injecting');

    const injectResults = await setCookiesBulk(collection.cookies, (done, total) => {
      if (onProgress) onProgress(done, total, 'injecting');
    });

    // Phase 3: 打开新标签页跳转（仅在注入至少成功一部分时）
    let tabInfo = null;
    if (sourceUrl && injectResults.success > 0) {
      if (onProgress) onProgress(1, 1, 'navigating');
      try {
        const tab = await chrome.tabs.create({ url: sourceUrl });
        tabInfo = { id: tab.id, url: sourceUrl };
      } catch (navErr) {
        console.error('[SmartCookie] Tab creation failed:', navErr);
        // 跳转失败不影响注入结果，只记录
      }
    }

    return {
      success: true,
      data: {
        injection: injectResults,
        navigation: tabInfo,
        sourceUrl
      }
    };
  } catch (err) {
    console.error('[SmartCookie] jumpAndInject error:', err);
    return { success: false, error: err.message };
  }
}

/**
 * 将 chrome.cookies API 返回的原始 Cookie 对象格式化为显示用
 * @param {Object} raw - chrome.cookies.Cookie 对象
 * @returns {Object} 标准化的 Cookie 对象
 */
function formatCookieForDisplay(raw) {
  return {
    name: raw.name,
    value: raw.value,
    domain: raw.domain,
    path: raw.path,
    expirationDate: raw.expirationDate || null,
    secure: raw.secure,
    httpOnly: raw.httpOnly,
    sameSite: raw.sameSite || 'lax',
    // 保留原始数据，方便后续序列化
    _raw: raw
  };
}

export { formatCookieForDisplay };
