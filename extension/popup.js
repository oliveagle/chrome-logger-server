// 状态管理
let isConnected = false;
let config = {};
let debugMode = false;

// DOM 元素
const statusText = document.getElementById('status-text');
const connectBtn = document.getElementById('connect-btn');
const backendUrl = document.getElementById('backend-url');
const authToken = document.getElementById('auth-token');
const logLevel = document.getElementById('log-level');
const logsContainer = document.getElementById('logs');
const logTemplate = document.getElementById('log-template');
const saveBtn = document.getElementById('save-btn');
const debugBtn = document.getElementById('debug-btn');
const clearBtn = document.getElementById('clear-btn');

// 从 storage 加载配置
function loadConfig() {
  chrome.storage.local.get(['config'], (result) => {
    if (result.config) {
      config = result.config;
      document.getElementById('backend-url').value = config.backendUrl || '';
      document.getElementById('auth-token').value = config.authToken || '';
      document.getElementById('log-level').value = config.logLevel || 'info';
      debugMode = config.debug || false;
      updateDebugButton();
      updateStatus(config.enabled ? '已连接' : '未连接');
    }
  });
}

// 更新状态
function updateStatus(status) {
  statusText.textContent = status;
  connectBtn.disabled = isConnected;
  connectBtn.style.backgroundColor = isConnected ? '#3a3a5a' : '#4a9eff';
}

// 更新调试按钮
function updateDebugButton() {
  debugBtn.textContent = debugMode ? '调试模式：开' : '调试模式：关';
  debugBtn.style.backgroundColor = debugMode ? '#28a745' : '#6c757d';
}

// 添加日志
function addLog(level, data) {
  const entry = logTemplate.cloneNode(true);
  const timestampSpan = entry.querySelector('.timestamp');
  const messageSpan = entry.querySelector('.message');

  if (data.timestamp) {
    timestampSpan.textContent = new Date(data.timestamp).toLocaleTimeString();
  }

  if (data.message) {
    messageSpan.textContent = data.message;
  } else if (data.messages && data.messages.length > 0) {
    messageSpan.textContent = data.messages.map(m => m.message || m).join(' ');
  }

  entry.classList.add('log-entry', level);
  logsContainer.insertBefore(entry, logsContainer.firstChild);
}

// 清空日志
function clearLogs() {
  const children = Array.from(logsContainer.children);
  children.forEach(child => {
    logsContainer.removeChild(child);
  });
  // 通知后端清空日志
  const url = backendUrl.value.trim();
  if (url) {
    fetch(`${url}/api/console/clear`, { method: 'DELETE' }).catch(() => {});
  }
  addLog('info', { timestamp: Date.now(), message: '日志已清空' });
}

// 保存配置
function saveConfig() {
  const newConfig = {
    enabled: true,
    backendUrl: backendUrl.value,
    authToken: authToken.value,
    logLevel: logLevel.value,
    debug: debugMode
  };

  chrome.storage.local.set({ config: newConfig }, () => {
    config = newConfig;
    isConnected = true;
    updateStatus('已保存 - 已连接');

    // 通知 background 更新配置
    chrome.runtime.sendMessage({
      type: 'TOGGLE_LOGGER',
      enabled: true,
      backendUrl: newConfig.backendUrl,
      authToken: newConfig.authToken,
      logLevel: newConfig.logLevel,
      debug: debugMode
    });
  });
}

// 连接到插件
function connect() {
  const url = backendUrl.value.trim();
  const token = authToken.value.trim();
  const level = logLevel.value;

  if (!url) {
    alert('请先设置后端 URL');
    return;
  }

  chrome.runtime.sendMessage({
    type: 'TOGGLE_LOGGER',
    enabled: true,
    backendUrl: url,
    authToken: token,
    logLevel: level,
    debug: debugMode
  });

  updateStatus('正在连接...');
}

// 切换调试模式
function toggleDebug() {
  debugMode = !debugMode;
  updateDebugButton();

  // 通知 background 更新调试模式
  chrome.runtime.sendMessage({
    type: 'TOGGLE_LOGGER',
    enabled: config.enabled || true,
    backendUrl: config.backendUrl || backendUrl.value,
    authToken: config.authToken || authToken.value,
    logLevel: config.logLevel || logLevel.value,
    debug: debugMode
  });

  // 保存配置
  chrome.storage.local.set({ config: { ...config, debug: debugMode } });
}

// 监听配置响应
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'LOGGER_STATUS') {
    isConnected = message.connected;
    updateStatus(message.connected ? '已连接' : '未连接');
    if (message.connected) {
      fetchLogs();
    }
  } else if (message.type === 'LOG_ENTRY') {
    addLog(message.data.level, message.data);
  } else if (message.type === 'LOGS_CLEARED') {
    logsContainer.innerHTML = '';
    addLog('info', { timestamp: Date.now(), message: '日志已清空' });
  }
});

// 从后端获取日志
async function fetchLogs() {
  const url = backendUrl.value.trim();
  if (!url) return;

  try {
    const response = await fetch(`${url}/api/console/logs`);
    const result = await response.json();
    if (result.success && result.logs) {
      result.logs.forEach(log => {
        addLog(log.level, log);
      });
    }
  } catch (error) {
    console.error('Failed to fetch logs:', error);
  }
}

// 事件绑定
connectBtn.addEventListener('click', connect);
saveBtn.addEventListener('click', saveConfig);
debugBtn.addEventListener('click', toggleDebug);
clearBtn.addEventListener('click', clearLogs);

// 初始化
loadConfig();
