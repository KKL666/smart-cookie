/**
 * Smart Cookie Manager - Content Script
 * 内容脚本（在当前页面上下文中运行）
 * 当前版本的 Cookie 操作主要通过 chrome.cookies API（在 Service Worker 中），
 * 此脚本保留用于未来扩展（如页面级 Cookie 拦截、自动检测等）
 */

// 监听来自 Service Worker 的消息（预留）
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'getPageInfo') {
    // 返回当前页面的基本信息
    sendResponse({
      url: window.location.href,
      domain: window.location.hostname,
      title: document.title,
      cookiesEnabled: navigator.cookieEnabled
    });
    return true;
  }
});

console.log('[SmartCookie] Content script loaded');
