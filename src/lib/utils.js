/**
 * Smart Cookie Manager - 工具函数模块
 * 提供通用的工具函数：ID 生成、日期格式化、防抖、深拷贝、过期判断
 */

/**
 * 生成短 ID（用于 collection 标识）
 * @returns {string} 格式为 "col-" + 8 位随机字符
 */
export function generateId() {
  // crypto.randomUUID() 在 Service Worker 中可用，返回类似 "abc123de-..."
  // 取第一段作为短 ID
  const uuid = crypto.randomUUID();
  return 'col-' + uuid.split('-')[0];
}

/**
 * 格式化 ISO 日期字符串为可读格式
 * @param {string} isoString - ISO 8601 日期字符串
 * @returns {string} 如 "2024-01-20 14:22"
 */
export function formatDate(isoString) {
  if (!isoString) return '-';
  const d = new Date(isoString);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${h}:${min}`;
}

/**
 * 防抖函数
 * @param {Function} fn - 需要防抖的函数
 * @param {number} ms - 延迟毫秒数
 * @returns {Function} 防抖后的函数
 */
export function debounce(fn, ms = 300) {
  let timer = null;
  return function (...args) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), ms);
  };
}

/**
 * 深拷贝对象（JSON 安全类型）
 * @param {*} obj - 要拷贝的对象
 * @returns {*} 深拷贝结果
 */
export function deepClone(obj) {
  if (obj === null || obj === undefined) return obj;
  return JSON.parse(JSON.stringify(obj));
}

/**
 * 安全化名称（去除不安全的文件名字符）
 * @param {string} str - 原始名称
 * @returns {string} 安全名称
 */
export function sanitizeName(str) {
  if (!str) return '';
  return str.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
}

/**
 * 判断 Cookie 是否已过期
 * @param {Object} cookie - Cookie 对象（含 expirationDate 字段）
 * @returns {boolean} true 表示已过期
 */
export function isExpired(cookie) {
  // 没有 expirationDate 的是 Session Cookie，永不过期
  if (!cookie.expirationDate) return false;
  // expirationDate 是 Unix 时间戳（秒），需要转为毫秒
  return cookie.expirationDate * 1000 < Date.now();
}

/**
 * 判断 Cookie 是否即将过期（默认 7 天内）
 * @param {Object} cookie - Cookie 对象
 * @param {number} daysThreshold - 阈值天数
 * @returns {boolean}
 */
export function isExpiringSoon(cookie, daysThreshold = 7) {
  if (!cookie.expirationDate) return false;
  const remaining = cookie.expirationDate * 1000 - Date.now();
  return remaining > 0 && remaining < daysThreshold * 24 * 60 * 60 * 1000;
}

/**
 * 格式化 Unix 时间戳为可读日期
 * @param {number} timestamp - Unix 秒级时间戳
 * @returns {string} 可读日期或 "Session"
 */
export function formatExpiry(timestamp) {
  if (!timestamp) return 'Session';
  return formatDate(new Date(timestamp * 1000).toISOString());
}

/**
 * 截断字符串（过长时加省略号）
 * @param {string} str - 原字符串
 * @param {number} maxLen - 最大长度
 * @returns {string}
 */
export function truncate(str, maxLen = 50) {
  if (!str) return '';
  return str.length > maxLen ? str.slice(0, maxLen) + '…' : str;
}
