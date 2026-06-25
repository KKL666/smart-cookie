/**
 * Smart Cookie Manager - 搜索引擎模块
 * 实现针对 Cookie 集合的全文搜索功能
 * 支持中文（CJK bigram 分词）和英文（空格分词）混合搜索
 */

/**
 * 对文本进行分词
 * 中文使用 bigram（二元组）分词，英文按空格和标点分词
 *
 * @param {string} text - 要分词的文本
 * @returns {string[]} 分词结果数组（已去重、转小写）
 */
export function tokenize(text) {
  if (!text || typeof text !== 'string') return [];

  const tokens = new Set();
  const str = text.toLowerCase().trim();

  let i = 0;
  let currentWord = '';

  while (i < str.length) {
    const char = str[i];
    const code = str.charCodeAt(i);

    // 判断是否为 CJK 字符（基本汉字、扩展区）
    const isCJK = (code >= 0x4E00 && code <= 0x9FFF) ||
      (code >= 0x3400 && code <= 0x4DBF) ||
      (code >= 0x20000 && code <= 0x2A6DF) ||
      (code >= 0xF900 && code <= 0xFAFF);

    if (isCJK) {
      // 先把前面积累的英文词加入
      if (currentWord.trim()) {
        tokens.add(currentWord.trim());
        currentWord = '';
      }
      // CJK bigram：当前字 + 下一个字
      if (i + 1 < str.length && isCJKChar(str.charCodeAt(i + 1))) {
        tokens.add(char + str[i + 1]);
      }
      // 单个字也加入（用于单字搜索）
      tokens.add(char);
      i++;
    } else if (char === ' ' || char === '-' || char === '_' || char === '.' || char === ',' ||
      char === '、' || char === '，' || char === '。' || char === '/' || char === '\\') {
      // 分隔符：把当前词加入，重置
      if (currentWord.trim()) {
        tokens.add(currentWord.trim());
        currentWord = '';
      }
      i++;
    } else {
      currentWord += char;
      i++;
    }
  }

  // 处理最后一个词
  if (currentWord.trim()) {
    tokens.add(currentWord.trim());
  }

  // 同时把整个文本加入（支持完整匹配）
  tokens.add(str);

  return Array.from(tokens).filter(t => t.length > 0);
}

/**
 * 判断字符是否为 CJK 字符
 * @param {number} code - Unicode 码点
 * @returns {boolean}
 */
function isCJKChar(code) {
  return (code >= 0x4E00 && code <= 0x9FFF) ||
    (code >= 0x3400 && code <= 0x4DBF) ||
    (code >= 0x20000 && code <= 0x2A6DF) ||
    (code >= 0xF900 && code <= 0xFAFF);
}

/**
 * 重建搜索索引
 * @param {Array} collections - 所有集合对象的数组
 * @returns {Object} { terms: { token: [id, ...] }, domains: { domain: [id, ...] } }
 */
export function rebuildIndex(collections) {
  const terms = {};
  const domains = {};

  for (const col of collections) {
    const id = col.id;
    // 对集合名称分词
    const nameTokens = tokenize(col.name);

    for (const token of nameTokens) {
      if (!terms[token]) terms[token] = [];
      if (!terms[token].includes(id)) {
        terms[token].push(id);
      }
    }

    // 注册域名索引
    if (col.sourceDomain) {
      const domain = col.sourceDomain.toLowerCase();
      if (!domains[domain]) domains[domain] = [];
      if (!domains[domain].includes(id)) {
        domains[domain].push(id);
      }

      // 同时索引域名片段（如 "zhihu" from "zhihu.com"）
      const parts = domain.split('.');
      for (const part of parts) {
        if (part.length > 2) { // 忽略 "com", "cn" 等太短的 TLD
          if (!terms[part]) terms[part] = [];
          if (!terms[part].includes(id)) {
            terms[part].push(id);
          }
        }
      }
    }

    // 对集合名称进行前缀索引（如 "知乎" → 搜 "知" 也能找到）
    if (col.name) {
      const prefix = col.name.toLowerCase();
      if (!terms[prefix]) terms[prefix] = [];
      if (!terms[prefix].includes(id)) {
        terms[prefix].push(id);
      }
    }
  }

  return { terms, domains };
}

/**
 * 向索引中增量添加一个集合（无需全量重建）
 * @param {Object} index - 当前索引 { terms, domains }
 * @param {Object} collection - 要添加的集合对象
 * @returns {Object} 更新后的索引
 */
export function addToIndex(index, collection) {
  const { terms, domains } = index;
  const id = collection.id;

  // 索引集合名称
  const nameTokens = tokenize(collection.name);
  for (const token of nameTokens) {
    if (!terms[token]) terms[token] = [];
    if (!terms[token].includes(id)) {
      terms[token].push(id);
    }
  }

  // 索引域名
  if (collection.sourceDomain) {
    const domain = collection.sourceDomain.toLowerCase();
    if (!domains[domain]) domains[domain] = [];
    if (!domains[domain].includes(id)) {
      domains[domain].push(id);
    }

    const parts = domain.split('.');
    for (const part of parts) {
      if (part.length > 2) {
        if (!terms[part]) terms[part] = [];
        if (!terms[part].includes(id)) {
          terms[part].push(id);
        }
      }
    }
  }

  // 名称全文索引
  if (collection.name) {
    const prefix = collection.name.toLowerCase();
    if (!terms[prefix]) terms[prefix] = [];
    if (!terms[prefix].includes(id)) {
      terms[prefix].push(id);
    }
  }

  return { terms, domains };
}

/**
 * 从索引中增量移除一个集合（无需全量重建）
 * @param {Object} index - 当前索引 { terms, domains }
 * @param {string} collectionId - 要移除的集合 ID
 * @returns {Object} 更新后的索引
 */
export function removeFromIndex(index, collectionId) {
  const { terms, domains } = index;

  // 从所有 term 条目中移除该 ID
  for (const token of Object.keys(terms)) {
    terms[token] = terms[token].filter(id => id !== collectionId);
    if (terms[token].length === 0) {
      delete terms[token]; // 清理空条目
    }
  }

  // 从所有 domain 条目中移除该 ID
  for (const domain of Object.keys(domains)) {
    domains[domain] = domains[domain].filter(id => id !== collectionId);
    if (domains[domain].length === 0) {
      delete domains[domain];
    }
  }

  return { terms, domains };
}

/**
 * 搜索 Cookie 集合
 * 从索引中查找匹配的集合 ID，按相关性排序返回
 *
 * @param {string} query - 搜索关键词
 * @param {Array} collections - 集合摘要数组（来自 getAllCollections）
 * @param {Object} searchIndex - 搜索索引（来自 getSearchIndex）
 * @returns {Array} 匹配的集合摘要数组，按相关性排序
 */
export function search(query, collections, searchIndex) {
  if (!query || !query.trim()) {
    // 空查询：返回所有集合
    return collections;
  }

  const q = query.toLowerCase().trim();
  const tokens = tokenize(q);
  const { terms = {}, domains = {} } = searchIndex || {};

  // 收集每个匹配集合的分数
  const scores = {};

  for (const token of tokens) {
    // 从 terms 索引中查找
    const termMatches = terms[token] || [];
    // 从 domains 索引中查找
    const domainMatches = domains[token] || [];

    for (const id of termMatches) {
      scores[id] = (scores[id] || 0) + 3; // term 匹配权重 3
    }
    for (const id of domainMatches) {
      scores[id] = (scores[id] || 0) + 5; // domain 匹配权重 5
    }
  }

  // 额外加分：集合名称精确包含查询字符串
  const collectionMap = {};
  for (const c of collections) {
    collectionMap[c.id] = c;

    if (c.name && c.name.toLowerCase().includes(q)) {
      scores[c.id] = (scores[c.id] || 0) + 10; // 名称精确包含加分 10
    }
    if (c.sourceDomain && c.sourceDomain.toLowerCase().includes(q)) {
      scores[c.id] = (scores[c.id] || 0) + 5; // 域名包含加分 5
    }
  }

  // 按分数降序排列，只返回匹配的集合
  return collections
    .filter(c => scores[c.id] !== undefined)
    .sort((a, b) => {
      // 先按分数
      const scoreDiff = (scores[b.id] || 0) - (scores[a.id] || 0);
      if (scoreDiff !== 0) return scoreDiff;
      // 分数相同按更新时间
      return new Date(b.updatedAt) - new Date(a.updatedAt);
    });
}
