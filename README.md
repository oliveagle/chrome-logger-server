# Hardclaw Console Logger

一个 Chrome 扩展，用于拦截网页中的 `console.log` 日志并发送到后端服务器进行集中管理。

## 项目结构

```
chrome-logger-server/
├── extension/              # Chrome 扩展
│   ├── manifest.json       # 扩展配置文件
│   ├── background.js       # Background Service Worker
│   ├── chrome-logger-server.js  # Content Script
│   ├── page-script.js      # Page Script (注入到页面)
│   ├── popup.html          # 弹出窗口 UI
│   └── popup.js            # 弹出窗口逻辑
├── main.go                 # Go 后端服务器
├── test.html               # 测试页面
└── README.md               # 本文档
```

## 架构设计

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Page Script   │────▶│  Content Script │────▶│    Background   │
│ (页面上下文)     │postMessage│ (隔离世界)       │chrome.runtime    │ (Service Worker)│
└─────────────────┘     └─────────────────┘     └─────────────────┘
                                                           │
                                                           │ fetch HTTP
                                                           ▼
                                                    ┌─────────────────┐
                                                    │   Backend Server │
                                                    │   (Go HTTP)      │
                                                    └─────────────────┘
```

### 为什么需要 Page Script？

Chrome 扩展的 Content Script 运行在**隔离世界（Isolated World）**中：
- Content Script 有自己的 JavaScript 上下文
- 修改 `console.log` 只影响自己，不影响页面脚本
- DevTools Console 使用的是原生 `console`，不会被扩展覆盖

解决方案：通过注入 `<script>` 标签将 Page Script 注入到页面上下文中，直接拦截页面的 `console` 方法。

## 功能特性

- ✅ 拦截 `console.log`、`console.info`、`console.warn`、`console.error`、`console.debug`
- ✅ 支持日志级别过滤（debug/info/warn/error）
- ✅ 调试模式开关（可选显示详细日志）
- ✅ 后端 URL 配置
- ✅ 认证 Token 支持
- ✅ 实时日志查看

## 安装扩展

1. 打开 Chrome，访问 `chrome://extensions/`
2. 打开右上角的 **开发者模式**
3. 点击 **加载已解压的扩展程序**
4. 选择 `extension/` 目录

## 使用方法

### 1. 启动后端服务器

```bash
cd /path/to/chrome-logger-server
go run main.go
```

服务器默认运行在 `http://localhost:8080`

### 2. 配置扩展

1. 点击扩展图标打开 popup 窗口
2. 设置后端 URL（默认 `http://localhost:8080`）
3. （可选）设置认证 Token
4. 选择日志级别
5. 点击 **保存配置**

### 3. 调试模式

- 点击 **调试模式** 按钮切换开关状态
- 开启后会在 Console 中显示详细的日志链路：
  - `[Hardclaw Page]` - Page Script 日志
  - `[Hardclaw Content]` - Content Script 日志
  - `[Hardclaw Background]` - Background Service Worker 日志

### 4. 测试

打开任意网页，在页面的 `<script>` 中调用：

```javascript
console.log('测试消息 123');
```

日志会被发送到后端服务器。

**注意**: 在 DevTools Console 中直接输入 `console.log` 不会被拦截，因为 DevTools 使用原生 `console`。

## API 接口

### POST /api/console/log

接收日志条目

**请求体**:
```json
{
  "level": "info",
  "message": "日志内容",
  "url": "https://example.com",
  "source": "chrome_debug_ext",
  "tabId": 123,
  "tabUrl": "https://example.com",
  "frameId": 0,
  "timestamp": 1710345600000
}
```

**响应**:
```json
{
  "success": true,
  "count": 1
}
```

### GET /api/console/logs

获取所有日志

**响应**:
```json
{
  "success": true,
  "logs": [...],
  "count": 10
}
```

### DELETE /api/console/clear

清空日志

**响应**:
```json
{
  "success": true,
  "message": "Logs cleared"
}
```

### GET /health

健康检查

**响应**:
```json
{
  "status": "ok",
  "time": "2026-03-13T15:00:00Z"
}
```

## 配置说明

| 配置项 | 说明 | 默认值 |
|--------|------|--------|
| `enabled` | 是否启用日志拦截 | `true` |
| `backendUrl` | 后端服务器地址 | `http://localhost:8080` |
| `logLevel` | 日志级别（debug/info/warn/error） | `info` |
| `authToken` | 认证 Token | `''` |
| `debug` | 调试模式开关 | `false` |

## 开发说明

### 调试日志

调试模式下会输出以下格式的日志：

- **Page Script**: `[Hardclaw Page] 发送日志：{...}`
- **Content Script**: `[Hardclaw Content] 收到 page script 消息：{...}`
- **Background**: `[Hardclaw Background] 处理日志：{...}`

### 消息流转

1. **页面 → Page Script**: `console.log()` 调用被拦截
2. **Page Script → Content Script**: 通过 `window.postMessage()` 发送
3. **Content Script → Background**: 通过 `chrome.runtime.sendMessage()` 转发
4. **Background → Backend**: 通过 HTTP POST 发送到后端

## 常见问题

### Q: 为什么在 DevTools Console 中直接输入 `console.log` 没有被拦截？

A: DevTools Console 使用的是原生 `console`，不会被扩展覆盖。需要在页面的 `<script>` 中调用才会被拦截。

### Q: 日志发送失败？

A: 检查以下几点：
1. 后端服务器是否运行
2. 后端 URL 是否正确
3. 查看 Background 的 Service Worker Console 是否有错误

### Q: 如何查看详细的日志链路？

A: 在 popup 中开启 **调试模式**，然后查看网页的开发者工具 Console。

## 许可证

MIT License
