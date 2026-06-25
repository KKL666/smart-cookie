/**
 * Smart Cookie Manager - Service Worker 入口
 * Manifest V3 后台服务，负责：
 * 1. 扩展安装/升级时的存储初始化
 * 2. 接收 popup 消息并分发到消息处理器
 * 3. 管理 Cookie 操作的生命周期
 */

import { initStorage } from '../lib/storage-manager.js';
import { handleMessage } from '../lib/message-handler.js';

// ========== 生命周期事件 ==========

/**
 * 扩展安装或更新时触发
 * 初始化数据结构，确保 schema 版本正确
 */
chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('[SmartCookie] onInstalled:', details.reason);

  await initStorage();

  if (details.reason === 'install') {
    console.log('[SmartCookie] First install - storage initialized');
  } else if (details.reason === 'update') {
    console.log(`[SmartCookie] Updated from ${details.previousVersion} - storage migrated if needed`);
  }
});

// ========== 消息通信 ==========

/**
 * 接收来自 popup 的消息
 * 返回 true 表示异步响应（保持消息通道开放）
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // 异步处理消息
  handleMessage(message, sender)
    .then(response => {
      sendResponse(response);
    })
    .catch(err => {
      console.error('[SmartCookie] Unhandled error:', err);
      sendResponse({ success: false, error: err.message || '未知错误' });
    });

  // 必须返回 true 以保持消息通道开放（等待异步 sendResponse）
  return true;
});

// ========== 启动日志 ==========

console.log('[SmartCookie] Service Worker started');
