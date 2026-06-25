# CLAUDE.md

本文件为 Claude Code (claude.ai/code) 在此仓库中工作时提供指导。

## 常用命令

```bash
# 运行全部单元测试
node tests/run-all.mjs

# 单独语法检查（popup 脚本非 ES module，用 .js 后缀）
node --check src/lib/storage-manager.js
node --check src/popup/popup.js
```

## 架构

Chrome 扩展（Manifest V3），用于跨站 Cookie 管理 — 提取、注入、导入导出、搜索。

### 双上下文、双模块系统

| 上下文 | 模块系统 | 入口文件 |
|--------|---------|---------|
| **Service Worker**（后台） | ES modules（`import`/`export`） | `src/background/service-worker.js` |
| **Popup**（UI） | 经典 `<script>` 标签，全局函数命名空间 | `src/popup/popup.js` |

Popup **不能**使用 ES modules — Chrome MV3 弹窗不支持 `<script type="module">`。`ui-utils.js` 和 `panel-*.js` 中的所有函数都是全局函数，通过共享的 `state` 对象（作为参数传入）来通信。

### 通信流程

```
Popup UI  ──chrome.runtime.sendMessage({action, payload})──>  Service Worker
                                                               message-handler.js 根据 action 分发
                                                               StorageManager / ImportExport / CookieOps
Popup UI  <──{success, data?, error?}───────────────────────  (异步响应)
```

所有 popup↔SW 通信通过 `src/lib/message-handler.js` 的单一消息处理器，用 switch-case 按 `message.action` 分发，每个 handler 返回 `{ success, data?, error? }`。

### 脚本加载顺序（popup.html）

`<script>` 标签顺序很重要 — 后面的脚本依赖前面的全局函数：

```
ui-utils.js  →  panel-settings.js  →  panel-collections.js  →  panel-detail.js  →  panel-current.js  →  popup.js
```

- `ui-utils.js`：toast、modal、progress、格式化、冲突弹窗 — 无依赖
- `panel-*.js`：每个文件对应 UI 中的一个面板/标签页
- `popup.js`：state 对象、`bindEvents()`、`switchPanel()`、共享处理器如 `onJumpAndInject()` 和 `onFileSelected()`

### State 对象

在 `popup.js` 中声明的单一可变对象，作为第一个参数传给所有面板函数：

```js
const state = {
  currentPanel, currentDetailId, currentPageData, searchQuery,
  collections: [],       // [{ id, name, sourceDomain, cookieCount, updatedAt }]
  selectMode: false,     // 多选批量模式
  selectedIds: new Set(),
  settings: { defaultExportFormat, confirmBeforeInject, confirmBeforeDelete, autoCleanExpired, theme }
};
```

### Storage 存储结构（`chrome.storage.local`）

| Key | 结构 | 备注 |
|-----|------|------|
| `collections` | `{ [id]: { id, name, cookies[], sourceUrl, sourceDomain, createdAt, updatedAt, cookieCount } }` | 以 ID 为 key 的对象，非数组 |
| `searchIndex` | `{ terms: { token: [id] }, domains: { domain: [id] } }` | 倒排索引，CJK bigram + 英文单词 |
| `settings` | `{ defaultExportFormat, confirmBeforeInject, confirmBeforeDelete, autoCleanExpired, theme }` | 通过 `updateSettings` action 更新 |
| `meta` | `{ version, lastMigration, totalCookies }` | Schema 版本追踪 |

`importAllCollections()` 通过 `{ ...existing, ...imported }` 合并 — 导入的集合**按 ID** 覆盖已有集合。如需按名称覆盖，先解析已有 ID，再用该 ID 作为导入集合的 ID。

### 重命名 / 覆盖逻辑

- `updateCollectionName`（在 `storage-manager.js`）：原地修改名称并重建搜索索引，**不检查**重名。
- `overwriteByName`（在导入 handler 中）：popup 传入 `{ name: existingId }` 时，导入 handler 使用已有 ID，使得 `importAllCollections` 的展开合并自然覆盖。
- Popup 通过 `ui-utils.js` 中的 `extractImportNames()` 对 JSON/Netscape 文本做轻量名称提取，在调用 SW 导入之前检测冲突。

### 核心库模块

| 模块 | 职责 |
|------|------|
| `domain-matcher.js` | RFC 6265 域名匹配、`buildCookieUrl()` 构建注入 URL |
| `cookie-parser.js` | 解析/序列化 Chrome JSON 和 Netscape txt 格式 |
| `cookie-operations.js` | `chrome.cookies` API 封装（getAll, set, remove, jumpAndInject） |
| `search-engine.js` | CJK bigram 分词 + 倒排索引，支持 `addToIndex`/`removeFromIndex` 增量更新 |
| `import-export.js` | 通过 `TextEncoder`→`btoa`→data URL 下载文件（避免 SW 中 `Blob`/`FileReader` 不可用） |
| `storage-manager.js` | 集合、设置、搜索索引的 CRUD；`getCollection()` 时自动清理过期 Cookie |
