/**
 * Smart Cookie Manager - 导入导出模块
 * 支持将 Cookie 集合导出为文件下载，以及从本地文件导入
 *
 * 导出格式：
 * - JSON (.json)：Chrome 标准格式，包含所有集合和元数据
 * - Netscape (.txt)：传统 HTTP Cookie 格式（仅包含 Cookie 数据，无集合结构）
 *
 * 导入格式：
 * - JSON：支持单个集合或完整导出的结构
 * - Netscape txt：自动包装为一个集合
 */

import {
  parseChromeJson,
  parseNetscape,
  serializeToChromeJson,
  serializeToNetscape,
  validateCookie,
  normalizeCookie
} from './cookie-parser.js';
import { generateId, sanitizeName } from './utils.js';
import { getRegistrableDomain } from './domain-matcher.js';

/**
 * 导出集合为 JSON 文件并触发下载
 * Serializes collections and triggers download via chrome.downloads API
 *
 * @param {Array} collections - 完整集合对象数组（含 cookies）
 * @param {string} filename - 文件名（不含后缀）
 * @returns {Promise<boolean>} 是否成功触发下载
 */
export async function exportToJson(collections, filename) {
  const exportData = {
    version: 1,
    exportedAt: new Date().toISOString(),
    collections: collections.map(c => ({
      id: c.id,
      name: c.name,
      sourceUrl: c.sourceUrl,
      sourceDomain: c.sourceDomain,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      cookieCount: c.cookies ? c.cookies.length : 0,
      cookies: (c.cookies || []).map(normalizeCookie)
    }))
  };

  const jsonStr = JSON.stringify(exportData, null, 2);
  return downloadText(jsonStr, `${filename || 'cookie-export'}.json`, 'application/json');
}

/**
 * 导出 Cookie 为 Netscape 格式文本文件
 * Netscape 格式无集合概念，将所有选中的 Cookie 合并到一个文件中
 *
 * @param {Array} cookies - Cookie 对象数组
 * @param {string} filename - 文件名
 * @returns {Promise<boolean>}
 */
export async function exportToNetscape(cookies, filename) {
  const text = serializeToNetscape(cookies);
  return downloadText(text, `${filename || 'cookies'}.txt`, 'text/plain');
}

/**
 * 从 JSON 字符串导入 Cookie 集合
 * 支持：
 * - 完整导出格式：{ version, exportedAt, collections: [...] }
 * - 单个集合格式：{ id, name, cookies: [...] }
 * - Cookie 数组格式：[{ name, value, domain, ... }]
 *
 * @param {string} raw - JSON 字符串
 * @returns {{ collections: Array, errors: Array }}
 */
export function importFromJson(raw) {
  const errors = [];
  const collections = [];

  try {
    const parsed = JSON.parse(raw);

    // 判断输入格式
    if (parsed.collections && Array.isArray(parsed.collections)) {
      // 完整导出格式
      for (const col of parsed.collections) {
        const result = buildCollectionFromImport(col);
        if (result.collection) {
          collections.push(result.collection);
        }
        errors.push(...result.errors);
      }
    } else if (parsed.cookies && Array.isArray(parsed.cookies)) {
      // 单个集合格式（含 name 和 cookies）
      const result = buildCollectionFromImport(parsed);
      if (result.collection) {
        collections.push(result.collection);
      }
      errors.push(...result.errors);
    } else if (Array.isArray(parsed)) {
      // Cookie 数组：自动包装为一个集合
      const { cookies: parsedCookies, errors: parseErrors } = parseChromeJson(raw);
      if (parsedCookies.length > 0) {
        const domain = parsedCookies[0]?.domain || 'unknown';
        const now = new Date().toISOString();
        collections.push({
          id: generateId(),
          name: `导入-${getRegistrableDomain(domain)}-${new Date().toLocaleDateString('zh-CN')}`,
          sourceDomain: getRegistrableDomain(domain),
          cookies: parsedCookies,
          cookieCount: parsedCookies.length,
          createdAt: now,
          updatedAt: now
        });
      }
      errors.push(...parseErrors);
    } else {
      errors.push('无法识别的 JSON 格式：需要 { collections: [...] }, { cookies: [...] } 或 Cookie 数组');
    }
  } catch (e) {
    errors.push(`JSON 解析失败: ${e.message}`);
  }

  return { collections, errors };
}

/**
 * 从 Netscape 格式文本导入 Cookie
 * Netscape 格式没有集合概念，所有 Cookie 会被包装为一个集合
 *
 * @param {string} raw - Netscape 格式文本
 * @returns {{ collections: Array, errors: Array }}
 */
export function importFromNetscape(raw) {
  const { cookies, errors } = parseNetscape(raw);

  if (cookies.length === 0) {
    return { collections: [], errors: [...errors, '未找到有效的 Cookie 数据'] };
  }

  // 确定主要域名
  const domains = new Set(cookies.map(c => getRegistrableDomain(c.domain)).filter(Boolean));
  const mainDomain = domains.size > 0 ? Array.from(domains)[0] : 'unknown';
  const domainLabel = domains.size === 1 ? mainDomain : `${mainDomain}+${domains.size - 1}更多`;

  const now = new Date().toISOString();
  const collection = {
    id: generateId(),
    name: `导入-Netscape-${domainLabel}-${new Date().toLocaleDateString('zh-CN')}`,
    sourceDomain: mainDomain,
    sourceUrl: '',
    cookies,
    cookieCount: cookies.length,
    createdAt: now,
    updatedAt: now
  };

  return { collections: [collection], errors };
}

// ========== Internal Helpers ==========

/**
 * 从导入的对象中构建集合
 * @param {Object} obj - 导入的原始对象
 * @returns {{ collection: Object|null, errors: Array }}
 */
function buildCollectionFromImport(obj) {
  const errors = [];
  const validCookies = [];

  if (!obj.cookies || !Array.isArray(obj.cookies)) {
    return { collection: null, errors: ['集合中缺少 cookies 数组'] };
  }

  for (let i = 0; i < obj.cookies.length; i++) {
    const c = obj.cookies[i];
    const validation = validateCookie(c);
    if (validation.valid) {
      validCookies.push(normalizeCookie(c));
    } else {
      errors.push(`Cookie #${i + 1} "${c.name || '?'}" 无效: ${validation.errors.join(', ')}`);
    }
  }

  if (validCookies.length === 0) {
    return { collection: null, errors: [...errors, '没有有效的 Cookie'] };
  }

  const domain = obj.sourceDomain ||
    getRegistrableDomain(validCookies[0]?.domain) ||
    'unknown';

  const now = new Date().toISOString();

  const collection = {
    id: obj.id || generateId(),
    name: obj.name || `导入-${domain}-${new Date().toLocaleDateString('zh-CN')}`,
    sourceUrl: obj.sourceUrl || '',
    sourceDomain: domain,
    cookies: validCookies,
    cookieCount: validCookies.length,
    createdAt: obj.createdAt || now,
    updatedAt: now
  };

  return { collection, errors };
}

/**
 * 触发浏览器下载文本文件
 * 使用 TextEncoder + btoa 直接构造 Data URL，无需 Blob 或 FileReader（兼容 Service Worker）
 *
 * @param {string} text - 文件文本内容
 * @param {string} suggestedName - 建议的文件名
 * @param {string} mimeType - MIME 类型
 * @returns {Promise<boolean>}
 */
async function downloadText(text, suggestedName, mimeType = 'application/json') {
  try {
    // TextEncoder → 字节数组 → 二进制字符串 → base64 → data URL
    // 跳过 Blob 和 FileReader，在 Service Worker 中也能正常工作
    const bytes = new TextEncoder().encode(text);
    const binStr = String.fromCharCode(...bytes);
    const dataUrl = `data:${mimeType};base64,${btoa(binStr)}`;

    await chrome.downloads.download({
      url: dataUrl,
      filename: suggestedName,
      saveAs: true // 让用户选择保存位置
    });

    return true;
  } catch (err) {
    console.error('[SmartCookie] downloadText error:', err);
    throw err;
  }
}

/**
 * 读取文件内容（从 popup 传入的 File 对象）
 * 在 popup 页面中通过 FileReader 读取后，将字符串传给 SW
 *
 * @param {File} file - 文件对象
 * @returns {Promise<string>} 文件文本内容
 */
export async function readFileContent(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsText(file);
  });
}
