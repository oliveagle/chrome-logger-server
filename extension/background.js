// Hardclaw Console Logger - Background Service Worker
// 负责接收 content script 的日志并发送到后端

// 配置
let config = {
  enabled: true,
  backendUrl: 'http://localhost:8080',
  logLevel: 'info', // debug, info, warn, error
  authToken: '',
  debug: false  // 调试模式开关
};

// 从 storage 加载配置
chrome.storage.local.get(['config']).then((result) => {
  if (result.config) {
    config = { ...config, ...result.config };
  }
  logDebug('Background 启动，配置:', config);
});

// 监听配置变更
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local' && changes.config) {
    config = { ...config, ...changes.config.newValue };
    logDebug('配置已更新:', config);
  }
});

// 调试日志函数
function logDebug(...args) {
  if (config.debug) {
    console.log('[Hardclaw Background]', ...args);
  }
}

// 接收来自 popup 或 content script 的消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  logDebug('收到消息:', message.type, 'from:', sender.id ? 'extension' : 'content');

  if (message.type === 'CONSOLE_LOG') {
    handleConsoleLog(message.data, sender);
    sendResponse({ success: true });
  } else if (message.type === 'TOGGLE_LOGGER') {
    // 从 popup 更新配置
    if (message.backendUrl) config.backendUrl = message.backendUrl;
    if (message.authToken !== undefined) config.authToken = message.authToken;
    if (message.logLevel) config.logLevel = message.logLevel;
    if (message.debug !== undefined) config.debug = message.debug;
    config.enabled = message.enabled;

    // 保存到 storage
    chrome.storage.local.set({ config }, () => {});

    // 立即响应发送者
    sendResponse({ success: true });

    // 发送状态广播到所有监听者（包括 popup）
    setTimeout(() => {
      chrome.runtime.sendMessage({ type: 'LOGGER_STATUS', connected: config.enabled }).catch(() => {});
    }, 100);

    // 通知所有标签页更新 logger 状态
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach(tab => {
        try {
          chrome.tabs.sendMessage(tab.id, {
            type: 'TOGGLE_LOGGER',
            enabled: config.enabled,
            debug: config.debug
          });
        } catch (e) {
          // 忽略无法发送的标签页
        }
      });
    });

    logDebug('配置已更新，通知所有标签页');
  }
  return true;
});

// 处理控制台日志
async function handleConsoleLog(logData, sender) {
  logDebug('处理日志:', logData);

  if (!config.enabled) {
    logDebug('Logger 未启用，跳过');
    return;
  }

  // 过滤日志级别
  const levelPriority = { debug: 0, info: 1, warn: 2, error: 3 };
  const currentPriority = levelPriority[config.logLevel] || 1;
  const logPriority = levelPriority[logData.level] || 1;

  if (logPriority < currentPriority) {
    logDebug(`日志级别 ${logData.level} 低于当前设置 ${config.logLevel}，跳过`);
    return;
  }

  // 添加来源信息
  const enrichedData = {
    ...logData,
    source: 'chrome_debug_ext',
    tabId: sender.tab?.id,
    tabUrl: sender.tab?.url,
    frameId: sender.frameId,
    timestamp: Date.now()
  };

  // 发送到后端
  try {
    logDebug('发送到后端:', config.backendUrl);
    const response = await fetch(`${config.backendUrl}/api/console/log`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.authToken ? { 'Authorization': `Bearer ${config.authToken}` } : {})
      },
      body: JSON.stringify(enrichedData)
    });
    logDebug('后端响应:', response.status);
  } catch (error) {
    console.error('[Hardclaw Background] 发送失败:', error);
  }
}

// 监听扩展图标点击事件
chrome.action.onClicked.addListener((tab) => {
  chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_LOGGER', enabled: !config.enabled });
});
