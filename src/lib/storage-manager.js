/**
 * Smart Cookie Manager - 存储管理模块
 * 管理 chrome.storage.local 中的 Cookie 集合（Collection）CRUD 操作
 * 维护搜索索引的自动更新
 */

import { generateId, deepClone } from './utils.js';
import { getRegistrableDomain } from './domain-matcher.js';
import { rebuildIndex, addToIndex, removeFromIndex } from './search-engine.js';

// Storage key 常量
const KEY_COLLECTIONS = 'collections';
const KEY_SEARCH_INDEX = 'searchIndex';
const KEY_SETTINGS = 'settings';
const KEY_META = 'meta';

const DEFAULT_SETTINGS = {
  defaultExportFormat: 'json',
  autoCleanExpired: true,
  language: 'auto'
};

const DEFAULT_META = {
  version: 1,
  lastMigration: null,
  totalCookies: 0
};

/**
 * 初始化存储（扩展安装时调用）
 * 如果存储为空则写入默认值
 */
export async function initStorage() {
  const data = await chrome.storage.local.get([KEY_COLLECTIONS, KEY_SEARCH_INDEX, KEY_SETTINGS, KEY_META]);

  const updates = {};
  if (!data[KEY_COLLECTIONS]) updates[KEY_COLLECTIONS] = {};
  if (!data[KEY_SEARCH_INDEX]) updates[KEY_SEARCH_INDEX] = { terms: {}, domains: {} };
  if (!data[KEY_SETTINGS]) updates[KEY_SETTINGS] = DEFAULT_SETTINGS;
  if (!data[KEY_META]) updates[KEY_META] = { ...DEFAULT_META, lastMigration: new Date().toISOString() };

  if (Object.keys(updates).length > 0) {
    await chrome.storage.local.set(updates);
    console.log('[SmartCookie] Storage initialized with defaults');
  }
}

// ========== Collection CRUD ==========

/**
 * 获取所有集合摘要（不含 Cookie 详细数据，用于列表展示）
 * @returns {Promise<Array>} 集合摘要数组
 */
export async function getAllCollections() {
  const data = await chrome.storage.local.get([KEY_COLLECTIONS]);
  const collections = data[KEY_COLLECTIONS] || {};

  // 返回摘要信息，不包含 cookies 数组（节省内存和传输开销）
  return Object.values(collections)
    .map(c => ({
      id: c.id,
      name: c.name,
      sourceDomain: c.sourceDomain,
      sourceUrl: c.sourceUrl,
      cookieCount: c.cookieCount || (c.cookies ? c.cookies.length : 0),
      createdAt: c.createdAt,
      updatedAt: c.updatedAt
    }))
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

/**
 * 获取单个集合的完整数据（含 Cookie 数组）
 * @param {string} id - 集合 ID
 * @returns {Promise<Object|null>} 集合对象或 null
 */
export async function getCollection(id) {
  const data = await chrome.storage.local.get([KEY_COLLECTIONS]);
  const collections = data[KEY_COLLECTIONS] || {};
  const collection = collections[id];

  if (!collection) return null;

  // 如果启用了自动清理，过滤掉过期的 Cookie
  const settings = await getSettings();
  if (settings.autoCleanExpired && collection.cookies) {
    const now = Date.now() / 1000; // Unix 秒
    const validCookies = collection.cookies.filter(c =>
      !c.expirationDate || c.expirationDate > now
    );
    if (validCookies.length !== collection.cookies.length) {
      collection.cookies = validCookies;
      collection.cookieCount = validCookies.length;
      await saveCollectionInternal(collection);
    }
  }

  return collection;
}

/**
 * 保存或更新一个集合
 * @param {Object} collection - 集合对象（新建时可不含 id，更新时必须含 id）
 * @returns {Promise<{ id: string }>} 保存后的集合 ID
 */
export async function saveCollection(collection) {
  const isNew = !collection.id;

  const now = new Date().toISOString();
  const saved = {
    ...collection,
    id: collection.id || generateId(),
    createdAt: collection.createdAt || now,
    updatedAt: now,
    cookieCount: collection.cookies ? collection.cookies.length : 0,
    sourceDomain: collection.sourceDomain || extractDomainFromCookies(collection.cookies)
  };

  await saveCollectionInternal(saved);

  // 重建搜索索引
  await rebuildSearchIndex();

  return { id: saved.id };
}

/**
 * 内部保存方法（增量更新索引，供批量操作使用）
 * @param {Object} collection - 集合对象
 */
async function saveCollectionInternal(collection) {
  const data = await chrome.storage.local.get([KEY_COLLECTIONS, KEY_SEARCH_INDEX]);
  const collections = data[KEY_COLLECTIONS] || {};

  const isUpdate = !!collections[collection.id];

  // 如果是更新，先从索引中移除旧的
  let index = data[KEY_SEARCH_INDEX] || { terms: {}, domains: {} };
  if (isUpdate) {
    index = removeFromIndex(index, collection.id);
  }

  collections[collection.id] = collection;

  // 增量添加到索引
  index = addToIndex(index, collection);

  await chrome.storage.local.set({
    [KEY_COLLECTIONS]: collections,
    [KEY_SEARCH_INDEX]: index
  });
}

/**
 * 删除单个集合
 * @param {string} id - 集合 ID
 */
export async function deleteCollection(id) {
  const data = await chrome.storage.local.get([KEY_COLLECTIONS, KEY_SEARCH_INDEX]);
  const collections = data[KEY_COLLECTIONS] || {};

  if (collections[id]) {
    delete collections[id];

    // 增量从索引中移除
    const index = data[KEY_SEARCH_INDEX] || { terms: {}, domains: {} };
    const newIndex = removeFromIndex(index, id);

    await chrome.storage.local.set({
      [KEY_COLLECTIONS]: collections,
      [KEY_SEARCH_INDEX]: newIndex
    });
  }
}

/**
 * 批量删除集合
 * @param {string[]} ids - 集合 ID 数组
 */
export async function deleteCollections(ids) {
  if (!ids || ids.length === 0) return;

  const data = await chrome.storage.local.get([KEY_COLLECTIONS]);
  const collections = data[KEY_COLLECTIONS] || {};

  let changed = false;
  for (const id of ids) {
    if (collections[id]) {
      delete collections[id];
      changed = true;
    }
  }

  if (changed) {
    await chrome.storage.local.set({ [KEY_COLLECTIONS]: collections });
    await rebuildSearchIndex();
  }
}

/**
 * 更新集合名称
 * @param {string} id - 集合 ID
 * @param {string} newName - 新名称
 */
export async function updateCollectionName(id, newName) {
  const data = await chrome.storage.local.get([KEY_COLLECTIONS]);
  const collections = data[KEY_COLLECTIONS] || {};

  if (collections[id]) {
    collections[id].name = newName;
    collections[id].updatedAt = new Date().toISOString();
    await chrome.storage.local.set({ [KEY_COLLECTIONS]: collections });
    await rebuildSearchIndex();
  }
}

// ========== Settings ==========

/**
 * 获取设置
 * @returns {Promise<Object>}
 */
export async function getSettings() {
  const data = await chrome.storage.local.get([KEY_SETTINGS]);
  return data[KEY_SETTINGS] || DEFAULT_SETTINGS;
}

/**
 * 更新设置（部分更新）
 * @param {Object} partial - 要更新的设置字段
 */
export async function updateSettings(partial) {
  const current = await getSettings();
  const updated = { ...current, ...partial };
  await chrome.storage.local.set({ [KEY_SETTINGS]: updated });
  return updated;
}

// ========== Internal Helpers ==========

/**
 * 从 Cookie 数组中提取注册域名
 * @param {Array} cookies - Cookie 数组
 * @returns {string}
 */
function extractDomainFromCookies(cookies) {
  if (!cookies || cookies.length === 0) return 'unknown';
  // 取第一个非空 domain
  const d = cookies.find(c => c.domain)?.domain || 'unknown';
  return getRegistrableDomain(d);
}

/**
 * 重建搜索索引（在 Collection 变更时调用）
 */
async function rebuildSearchIndex() {
  const data = await chrome.storage.local.get([KEY_COLLECTIONS]);
  const collections = data[KEY_COLLECTIONS] || {};
  const newIndex = rebuildIndex(Object.values(collections));
  await chrome.storage.local.set({ [KEY_SEARCH_INDEX]: newIndex });
}

/**
 * 获取当前搜索索引
 * @returns {Promise<Object>}
 */
export async function getSearchIndex() {
  const data = await chrome.storage.local.get([KEY_SEARCH_INDEX]);
  return data[KEY_SEARCH_INDEX] || { terms: {}, domains: {} };
}

/**
 * 获取所有集合的原始数据（供导入导出使用）
 * @returns {Promise<Object>} collections 对象
 */
export async function getAllRawCollections() {
  const data = await chrome.storage.local.get([KEY_COLLECTIONS]);
  return data[KEY_COLLECTIONS] || {};
}

/**
 * 批量导入集合（直接写入，供导入功能使用）
 * @param {Object} collectionsMap - { id: collection, ... }
 */
export async function importAllCollections(collectionsMap) {
  const data = await chrome.storage.local.get([KEY_COLLECTIONS]);
  const existing = data[KEY_COLLECTIONS] || {};
  const merged = { ...existing, ...collectionsMap };
  await chrome.storage.local.set({ [KEY_COLLECTIONS]: merged });
  await rebuildSearchIndex();
}
