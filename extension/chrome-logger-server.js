// Hardclaw Console Logger - Content Script
// 负责注入 page script 到页面中，并转发消息到 background

(function() {
  'use strict';

  // 防止重复注入
  if (window.__hardclawContentScriptInjected) {
    return;
  }
  window.__hardclawContentScriptInjected = true;

  // 配置
  let config = {
    debug: false  // 调试模式开关
  };

  // 日志输出函数（受 debug 开关控制）
  function logDebug(...args) {
    if (config.debug) {
      console.log('[Hardclaw Content]', ...args);
    }
  }

  console.log('[Hardclaw Content] 开始注入 page script...');

  // 创建 script 标签注入到页面
  const script = document.createElement('script');
  script.src = chrome.runtime.getURL('page-script.js');
  script.onload = function() {
    console.log('[Hardclaw Content] Page script 加载成功');
    this.remove();
  };
  script.onerror = function() {
    console.error('[Hardclaw Content] Page script 加载失败');
  };

  // 注入到页面
  (document.head || document.documentElement).appendChild(script);

  // 监听来自 page script 的 postMessage
  window.addEventListener('message', (event) => {
    // 验证消息来源
    if (!event.data || event.data.source !== 'hardclaw-logger') {
      return;
    }

    logDebug('收到 page script 消息:', event.data);

    // 转发给 background
    chrome.runtime.sendMessage({
      type: 'CONSOLE_LOG',
      data: event.data.data
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('[Hardclaw Content] 转发失败:', chrome.runtime.lastError);
      } else {
        logDebug('转发成功:', response);
      }
    });
  });

  // 监听来自 background 的消息
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'TOGGLE_LOGGER') {
      // 更新配置
      config = {
        ...config,
        enabled: message.enabled,
        debug: message.debug ?? config.debug
      };

      // 转发给 page script
      window.postMessage({
        source: 'hardclaw-content',
        type: 'CONFIG_UPDATE',
        config: config
      }, '*');

      logDebug('配置已更新:', config);
    }
    return true;
  });
})();
