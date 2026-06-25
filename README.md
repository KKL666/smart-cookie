# 🍪 Smart Cookie Manager

智能 Cookie 管理器 — Chrome 浏览器扩展，实现 Cookie 的全生命周期管理。

## 功能特性

### 1. 跨站提取与复用
- 一键提取当前页面的所有 Cookie
- 跨域名将已保存的 Cookie 注入到新的浏览器会话中
- 自动处理 domain/path/secure 匹配关系
- 支持同一网站不同账号的快速切换

### 2. 谷歌格式兼容
- 支持解析 **Chrome JSON** 格式（从 DevTools 或扩展导出）
- 支持解析 **Netscape HTTP Cookie File** 格式（curl/wget 传统 txt 格式）
- 导出时可选 JSON 或 Netscape 格式

### 3. 本地导入与导出
- 将 Cookie 集合导出为 `.json` 文件保存到本地
- 从本地 `.json` 或 `.txt` 文件导入 Cookie
- 导出文件包含完整的元数据（名称、域名、时间等）

### 4. 命名存储与搜索检索
- 保存 Cookie 时支持自定义命名（如"知乎-主账号-202310"）
- 内置全文搜索，支持中英文混合搜索
- 搜索结果按相关性排序（域名匹配 > 名称匹配 > 关键词匹配）

## 安装使用

### 开发模式加载

1. 打开 Chrome 浏览器，访问 `chrome://extensions/`
2. 开启右上角的「**开发者模式**」
3. 点击「**加载已解压的扩展程序**」
4. 选择本项目文件夹 `cookie/`
5. 扩展图标会出现在浏览器工具栏中

### 使用流程

#### 提取 Cookie
1. 打开目标网站（如 zhihu.com）并登录
2. 点击工具栏中的 🍪 图标打开弹窗
3. 切换到「**当前页面**」标签页
4. 点击「**刷新**」查看当前页面的所有 Cookie
5. 点击「**保存为集合**」，输入一个易记的名称

#### 注入 Cookie（免密登录）
1. 在新标签页中打开目标网站
2. 打开弹窗，在「**我的集合**」标签页中找到要注入的集合
3. 点击集合卡片查看详情
4. 点击「**注入全部**」按钮
5. 刷新页面即可恢复登录状态

#### 搜索
- 在搜索框中输入关键词（网站名、账号标识、日期等）
- 支持中文分词和英文单词搜索
- 实时过滤显示匹配结果

#### 导出/导入
- **导出**：点击标题栏的 ⤒ 按钮导出全部集合为 JSON 文件
- **导入**：点击标题栏的 ⤓ 按钮，选择 `.json` 或 `.txt` 文件

## 项目结构

```
cookie/
├── manifest.json                  # Chrome 扩展清单 (Manifest V3)
├── README.md                      # 本文件
├── icons/                         # 图标 (16/48/128)
└── src/
    ├── background/
    │   └── service-worker.js      # Service Worker 入口
    ├── popup/
    │   ├── popup.html             # 弹窗界面
    │   ├── popup.css              # 样式（支持暗色模式）
    │   └── popup.js               # UI 交互逻辑
    ├── lib/
    │   ├── utils.js               # 工具函数
    │   ├── domain-matcher.js      # 域名匹配（RFC 6265）
    │   ├── cookie-parser.js       # 格式解析（JSON + Netscape）
    │   ├── storage-manager.js     # 存储管理（chrome.storage）
    │   ├── cookie-operations.js   # Cookie 操作（chrome.cookies API）
    │   ├── search-engine.js       # 搜索引擎（CJK bigram 分词）
    │   ├── import-export.js       # 导入导出（文件 I/O）
    │   └── message-handler.js     # 消息路由（SW 侧）
    └── content/
        └── content-script.js      # 内容脚本（预留）
```

## 技术细节

### 权限说明

| 权限 | 用途 |
|------|------|
| `cookies` | 读取和写入浏览器 Cookie |
| `storage` | 本地持久化存储 Cookie 集合 |
| `activeTab` | 获取当前标签页的 URL |
| `downloads` | 导出文件到本地磁盘 |
| `host_permissions: <all_urls>` | 跨域名操作 Cookie（必需） |

### Cookie 安全

- **httpOnly Cookie**：通过 chrome.cookies API 可以读写（扩展特权），在 UI 中标有锁图标
- **Secure Cookie**：注入时自动使用 HTTPS 协议
- **SameSite**：默认使用 `lax`，导入的旧数据自动补全
- **过期 Cookie**：自动检测并跳过，可配置自动清理
- **导出警告**：导出文件包含 Cookie 明文值，请妥善保管

### 数据格式

#### Chrome JSON 格式
```json
[
  {
    "domain": ".zhihu.com",
    "expirationDate": 1735689600,
    "hostOnly": false,
    "httpOnly": true,
    "name": "z_c0",
    "path": "/",
    "sameSite": "lax",
    "secure": true,
    "value": "ABC123..."
  }
]
```

#### Netscape TXT 格式
```
# Netscape HTTP Cookie File
.zhihu.com	TRUE	/	TRUE	1735689600	z_c0	ABC123...
```

## License

MIT
