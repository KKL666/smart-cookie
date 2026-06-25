/**
 * Smart Cookie Manager - 消息处理器（Service Worker 侧）
 * 集中处理来自 popup 的消息，路由到相应模块，返回统一格式的响应
 *
 * Message protocol:
 *   Request:  { action: string, payload?: any }
 *   Response: { success: boolean, data?: any, error?: string }
 */

import * as CookieOps from './cookie-operations.js';
import * as StorageManager from './storage-manager.js';
import * as ImportExport from './import-export.js';
import { search } from './search-engine.js';

/**
 * 主消息处理器：根据 action 分发到具体处理函数
 * @param {Object} message - 来自 popup 的消息
 * @param {Object} sender - 发送者信息
 * @returns {Promise<Object>} 响应对象
 */
export async function handleMessage(message, sender) {
  const { action, payload } = message;

  try {
    switch (action) {
      // ========== Collection CRUD ==========
      case 'getCollections':
        return await handleGetCollections();

      case 'getCollection':
        return await handleGetCollection(payload);

      case 'saveCollection':
        return await handleSaveCollection(payload);

      case 'deleteCollection':
        return await handleDeleteCollection(payload);

      case 'deleteCollections':
        return await handleDeleteCollections(payload);

      case 'updateCollectionName':
        return await handleUpdateCollectionName(payload);

      // ========== Cookie Operations ==========
      case 'getCurrentPageCookies':
        return await handleGetCurrentPageCookies();

      case 'injectCookies':
        return await handleInjectCookies(payload);

      case 'setCookiesBulk':
        return await handleSetCookiesBulk(payload);

      case 'removeCookie':
        return await handleRemoveCookie(payload);

      case 'jumpAndInject':
        return await handleJumpAndInject(payload);

      // ========== Search ==========
      case 'search':
        return await handleSearch(payload);

      // ========== Import/Export ==========
      case 'exportToJson':
        return await handleExportToJson(payload);

      case 'exportToNetscape':
        return await handleExportToNetscape(payload);

      case 'importJson':
        return await handleImportJson(payload);

      case 'importNetscape':
        return await handleImportNetscape(payload);

      // ========== Settings ==========
      case 'getSettings':
        return await handleGetSettings();

      case 'updateSettings':
        return await handleUpdateSettings(payload);

      default:
        return { success: false, error: `未知操作: ${action}` };
    }
  } catch (err) {
    console.error(`[SmartCookie] Error handling "${action}":`, err);
    return { success: false, error: err.message };
  }
}

// ========== Collection Handlers ==========

async function handleGetCollections() {
  const collections = await StorageManager.getAllCollections();
  return { success: true, data: collections };
}

async function handleGetCollection(payload) {
  const { id } = payload || {};
  if (!id) return { success: false, error: '缺少集合 ID' };
  const collection = await StorageManager.getCollection(id);
  if (!collection) return { success: false, error: '集合不存在' };
  return { success: true, data: collection };
}

async function handleSaveCollection(payload) {
  if (!payload) return { success: false, error: '缺少集合数据' };
  const result = await StorageManager.saveCollection(payload);
  return { success: true, data: result };
}

async function handleDeleteCollection(payload) {
  const { id } = payload || {};
  if (!id) return { success: false, error: '缺少集合 ID' };
  await StorageManager.deleteCollection(id);
  return { success: true };
}

async function handleDeleteCollections(payload) {
  const { ids } = payload || {};
  if (!ids || !Array.isArray(ids)) return { success: false, error: '需要 ID 数组' };
  await StorageManager.deleteCollections(ids);
  return { success: true, data: { deletedCount: ids.length } };
}

async function handleUpdateCollectionName(payload) {
  const { id, name } = payload || {};
  if (!id || !name) return { success: false, error: '缺少 ID 或名称' };
  await StorageManager.updateCollectionName(id, name);
  return { success: true };
}

// ========== Cookie Operation Handlers ==========

async function handleGetCurrentPageCookies() {
  const result = await CookieOps.getCurrentPageCookies();
  return { success: true, data: result };
}

async function handleInjectCookies(payload) {
  const { collectionId } = payload || {};
  if (!collectionId) return { success: false, error: '缺少集合 ID' };

  const collection = await StorageManager.getCollection(collectionId);
  if (!collection) return { success: false, error: '集合不存在' };
  if (!collection.cookies || collection.cookies.length === 0) {
    return { success: false, error: '集合中没有 Cookie' };
  }

  const results = await CookieOps.setCookiesBulk(collection.cookies);
  return { success: true, data: results };
}

async function handleSetCookiesBulk(payload) {
  const { cookies } = payload || {};
  if (!cookies || !Array.isArray(cookies)) return { success: false, error: '需要 Cookie 数组' };
  const results = await CookieOps.setCookiesBulk(cookies);
  return { success: true, data: results };
}

async function handleRemoveCookie(payload) {
  const { cookie } = payload || {};
  if (!cookie) return { success: false, error: '缺少 Cookie 数据' };
  const removed = await CookieOps.removeCookie(cookie);
  return { success: removed };
}

// ========== Search Handler ==========

async function handleSearch(payload) {
  const { query } = payload || {};
  const collections = await StorageManager.getAllCollections();
  const searchIndex = await StorageManager.getSearchIndex();
  const results = search(query, collections, searchIndex);
  return { success: true, data: results };
}

// ========== Import/Export Handlers ==========

async function handleExportToJson(payload) {
  const { collectionIds, filename } = payload || {};
  let collections;

  if (collectionIds && Array.isArray(collectionIds) && collectionIds.length > 0) {
    // 导出指定的集合
    const rawCollections = await StorageManager.getAllRawCollections();
    collections = collectionIds.map(id => rawCollections[id]).filter(Boolean);
  } else {
    // 导出所有集合
    const rawCollections = await StorageManager.getAllRawCollections();
    collections = Object.values(rawCollections);
  }

  if (collections.length === 0) {
    return { success: false, error: '没有可导出的 Cookie 集合' };
  }

  await ImportExport.exportToJson(collections, filename || 'smart-cookie-export');
  return { success: true, data: { exportedCount: collections.length } };
}

async function handleExportToNetscape(payload) {
  const { collectionId, collectionIds } = payload || {};

  let allCookies = [];
  let filename = 'cookies';

  if (collectionIds && Array.isArray(collectionIds) && collectionIds.length > 0) {
    // 批量导出：合并多个集合的全部 Cookie
    const rawCollections = await StorageManager.getAllRawCollections();
    for (const id of collectionIds) {
      const col = rawCollections[id];
      if (col && col.cookies && col.cookies.length > 0) {
        allCookies.push(...col.cookies);
      }
    }
    if (allCookies.length === 0) {
      return { success: false, error: '选中的集合中没有 Cookie' };
    }
    filename = 'smart-cookie-batch';
  } else if (collectionId) {
    // 单个集合导出（向后兼容）
    const collection = await StorageManager.getCollection(collectionId);
    if (!collection) return { success: false, error: '集合不存在' };
    if (!collection.cookies || collection.cookies.length === 0) {
      return { success: false, error: '集合中没有 Cookie' };
    }
    allCookies = collection.cookies;
    filename = (collection.name || 'cookies').replace(/[<>:"/\\|?*]/g, '_');
  } else {
    return { success: false, error: '请指定要导出的集合' };
  }

  await ImportExport.exportToNetscape(allCookies, filename);
  return { success: true, data: { exportedCount: allCookies.length } };
}

async function handleImportJson(payload) {
  const { raw, overwriteByName } = payload || {};
  if (!raw) return { success: false, error: '缺少导入数据' };

  const { collections, errors } = ImportExport.importFromJson(raw);
  if (collections.length === 0) {
    return { success: false, error: errors.join('; ') || '没有有效的 Cookie 数据' };
  }

  // 转为 { id: collection } 格式后批量入库
  const collectionsMap = {};
  for (const c of collections) {
    // 如果指定了 overwriteByName，使用已有集合的 ID（覆盖更新）
    const id = (overwriteByName && overwriteByName[c.name]) || c.id;
    collectionsMap[id] = c;
  }
  await StorageManager.importAllCollections(collectionsMap);

  return {
    success: true,
    data: {
      importedCount: collections.length,
      totalCookies: collections.reduce((sum, c) => sum + (c.cookieCount || 0), 0),
      errors
    }
  };
}

async function handleImportNetscape(payload) {
  const { raw, overwriteByName } = payload || {};
  if (!raw) return { success: false, error: '缺少导入数据' };

  const { collections, errors } = ImportExport.importFromNetscape(raw);
  if (collections.length === 0) {
    return { success: false, error: errors.join('; ') || '没有有效的 Cookie 数据' };
  }

  const collectionsMap = {};
  for (const c of collections) {
    const id = (overwriteByName && overwriteByName[c.name]) || c.id;
    collectionsMap[id] = c;
  }
  await StorageManager.importAllCollections(collectionsMap);

  return {
    success: true,
    data: {
      importedCount: collections.length,
      totalCookies: collections.reduce((sum, c) => sum + (c.cookieCount || 0), 0),
      errors
    }
  };
}

// ========== Jump & Inject Handler ==========

async function handleJumpAndInject(payload) {
  const { collectionId } = payload || {};
  if (!collectionId) return { success: false, error: '缺少集合 ID' };

  // 验证集合存在且有 sourceUrl
  const collection = await StorageManager.getCollection(collectionId);
  if (!collection) return { success: false, error: '集合不存在' };
  if (!collection.sourceUrl) {
    return { success: false, error: '该集合没有记录来源 URL，无法自动跳转。请使用"注入全部"按钮手动注入。' };
  }

  const result = await CookieOps.jumpAndInject(collectionId);
  return result;
}

// ========== Settings Handlers ==========

async function handleGetSettings() {
  const settings = await StorageManager.getSettings();
  return { success: true, data: settings };
}

async function handleUpdateSettings(payload) {
  if (!payload) return { success: false, error: '缺少设置数据' };
  const settings = await StorageManager.updateSettings(payload);
  return { success: true, data: settings };
}
