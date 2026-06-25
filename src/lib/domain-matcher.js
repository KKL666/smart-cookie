/**
 * Smart Cookie Manager - 域名匹配模块
 * 实现 RFC 6265 域名匹配规则，为 Cookie 注入构造正确的 URL
 */

/**
 * 判断 Cookie 的 domain 是否匹配给定的 URL
 * 遵循 RFC 6265 第 5.1.3 节域名匹配算法
 *
 * @param {string} cookieDomain - Cookie 的 domain 属性（如 ".zhihu.com" 或 "zhihu.com"）
 * @param {string} url - 完整 URL（如 "https://www.zhihu.com/some/path"）
 * @returns {boolean} 是否匹配
 */
export function cookieDomainMatchesUrl(cookieDomain, url) {
  if (!cookieDomain || !url) return false;

  try {
    const urlObj = new URL(url);
    let host = urlObj.hostname.toLowerCase();

    // 去除前导点进行比较
    let d = cookieDomain.toLowerCase();
    if (d.startsWith('.')) {
      d = d.slice(1);
    }

    // 精确匹配
    if (host === d) return true;

    // 子域名匹配：cookie domain ".example.com" 匹配 "www.example.com"
    if (host.endsWith('.' + d)) return true;

    return false;
  } catch (e) {
    return false;
  }
}

/**
 * 为 Cookie 构造用于 chrome.cookies.set() 的有效 URL
 * 这是注入 Cookie 时最关键的步骤——URL 必须与 domain/path/secure 一致
 *
 * @param {Object} cookie - Cookie 对象（至少含 domain, path, secure 字段）
 * @returns {string} 构造的 URL
 */
export function buildCookieUrl(cookie) {
  // Secure Cookie 必须使用 https
  const scheme = cookie.secure ? 'https' : 'http';

  // 去除 domain 的前导点得到主机名
  let host = cookie.domain || '';
  if (host.startsWith('.')) {
    host = host.slice(1);
  }

  // 确保 path 以 / 开头
  let path = cookie.path || '/';
  if (!path.startsWith('/')) {
    path = '/' + path;
  }

  return `${scheme}://${host}${path}`;
}

/**
 * 从完整 URL 中提取域名（不含协议和路径）
 * @param {string} url - 完整 URL
 * @returns {string} 如 "www.zhihu.com"
 */
export function extractDomain(url) {
  try {
    return new URL(url).hostname;
  } catch (e) {
    return url;
  }
}

/**
 * 获取注册域名（TLD+1），用于按站点分组
 * 如 "www.zhihu.com" → "zhihu.com"
 *
 * @param {string} hostname - 主机名
 * @returns {string} 注册域名
 */
export function getRegistrableDomain(hostname) {
  if (!hostname) return '';

  // 去除前导点
  let h = hostname.startsWith('.') ? hostname.slice(1) : hostname;

  const parts = h.split('.');
  if (parts.length <= 1) return h;

  // 简化处理：取最后两级（对大多数域名有效）
  // 对于 co.uk 等特殊情况会略有偏差，但不影响 Cookie 操作
  if (parts.length === 2) return h;

  // 常见两级 TLD
  const twoLevelTlds = ['co.uk', 'com.cn', 'com.hk', 'co.jp', 'co.kr',
    'com.au', 'net.au', 'org.uk', 'ac.uk', 'gov.uk',
    'com.br', 'net.br', 'com.tw', 'com.sg'];
  const last2 = parts.slice(-2).join('.');
  if (twoLevelTlds.includes(last2) && parts.length > 2) {
    return parts.slice(-3).join('.');
  }

  return parts.slice(-2).join('.');
}

/**
 * 检查是否为公共后缀（基本判断）
 * 防止对 .com、.cn 等 TLD 写入 Cookie
 *
 * @param {string} domain - 要检查的域名
 * @returns {boolean} true 表示是公共后缀
 */
export function isPublicSuffix(domain) {
  if (!domain) return true;

  let d = domain.startsWith('.') ? domain.slice(1) : domain;

  // 单标签域名（如 "com"，但 "localhost" 除外）
  if (!d.includes('.') && d !== 'localhost') return true;

  return false;
}
