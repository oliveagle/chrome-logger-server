// Hardclaw Console Logger - Page Script
// 注入到页面上下文中，拦截 console 方法

(function() {
  'use strict';

  // 防止重复注入
  if (window.__hardclawPageScriptInjected) {
    return;
  }
  window.__hardclawPageScriptInjected = true;

  // 配置
  let config = {
    enabled: true,
    debug: false  // 调试模式开关
  };

  // 保存原始 console 方法
  const _log = console.log.bind(console);
  const _info = console.info.bind(console);
  const _warn = console.warn.bind(console);
  const _error = console.error.bind(console);
  const _debug = console.debug.bind(console);

  // 日志输出函数（受 debug 开关控制）
  function logDebug(...args) {
    if (config.debug) {
      _log('[Hardclaw Page]', ...args);
    }
  }

  // 监听配置更新
  window.addEventListener('message', (event) => {
    if (!event.data || event.data.source !== 'hardclaw-content') {
      return;
    }
    if (event.data.type === 'CONFIG_UPDATE') {
      config = { ...config, ...event.data.config };
      logDebug('配置已更新:', config);
    }
  });

  // 序列化函数
  function safeStringify(obj) {
    const seen = new WeakSet();
    return JSON.stringify(obj, (key, val) => {
      if (val != null && typeof val === "object") {
        if (seen.has(val)) return "[Circular]";
        seen.add(val);
      }
      return val;
    });
  }

  // 格式化日志参数
  function formatArgs(args) {
    return Array.from(args).map(arg => {
      try {
        if (typeof arg === 'string') return arg;
        if (arg instanceof Error) return `${arg.name}: ${arg.message}`;
        return safeStringify(arg);
      } catch (e) {
        return '[Unable to serialize]';
      }
    }).join(' ');
  }

  // 发送日志到 content script（通过 postMessage）
  function sendLog(level, args) {
    if (!config.enabled) {
      return;
    }

    const data = {
      type: 'CONSOLE_LOG',
      data: {
        level: level,
        message: formatArgs(args),
        url: window.location.href
      }
    };

    logDebug('发送日志:', data);

    // 使用 postMessage 发送到 content script
    window.postMessage({
      source: 'hardclaw-logger',
      ...data
    }, '*');
  }

  // 覆盖 console 方法
  console.log = function(...args) {
    _log.apply(console, args);
    sendLog('info', args);
  };

  console.info = function(...args) {
    _info.apply(console, args);
    sendLog('info', args);
  };

  console.warn = function(...args) {
    _warn.apply(console, args);
    sendLog('warn', args);
  };

  console.error = function(...args) {
    _error.apply(console, args);
    sendLog('error', args);
  };

  console.debug = function(...args) {
    _debug.apply(console, args);
    sendLog('debug', args);
  };

  _log('[Hardclaw Logger] Page script injected successfully');
})();
