// 极简 Chrome DevTools Protocol 测试工具（无第三方依赖，Node 22+ 的全局 WebSocket/fetch 即可）
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

export async function launchChrome({ width = 1440, height = 900, port = 0 } = {}) {
  if (port === 0) port = 9400 + Math.floor(Math.random() * 300);
  const tempBase = path.resolve(process.cwd(), '.tools');
  fs.mkdirSync(tempBase, { recursive: true });
  const profile = fs.mkdtempSync(path.join(tempBase, 'inkwild-cdp-'));
  const args = [
    '--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + profile,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--window-size=' + width + ',' + height,
    'about:blank'
  ];
  const proc = spawn(CHROME, args, { stdio: 'ignore' });
  let version = null;
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch('http://127.0.0.1:' + port + '/json/version'); if (r.ok) { version = await r.json(); break; } } catch {}
    await new Promise(r => setTimeout(r, 100));
  }
  if (!version) { try { proc.kill(); } catch {} throw new Error('Chrome CDP not available'); }
  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const page = tabs.find(t => t.type === 'page');
  if (!page) throw new Error('No page target');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });

  let nextId = 0;
  const pending = new Map();
  const listeners = new Map();
  const consoleLogs = [];
  const errors = [];

  ws.addEventListener('message', ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      if (!p) return;
      if (msg.error) p.reject(new Error(msg.error.message + ' ' + (msg.error.data || '')));
      else p.resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.consoleAPICalled') {
      const s = msg.params.args.map(a => a.value !== undefined ? String(a.value) : (a.description || '')).join(' ');
      consoleLogs.push('[' + msg.params.type + '] ' + s);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      errors.push((d.exception && (d.exception.description || d.exception.value)) || d.text || 'exception');
    } else if (msg.method === 'Log.entryAdded') {
      const en = msg.params.entry;
      consoleLogs.push('[log:' + en.level + '] ' + en.text);
      if (en.level === 'error') errors.push(en.text);
    }
    const arr = listeners.get(msg.method);
    if (arr) for (const fn of arr.slice()) fn(msg.params);
  });

  function call(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++nextId; pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  function on(method, fn) { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); }
  async function evaluate(expression) {
    const r = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, replMode: true });
    if (r.exceptionDetails) {
      const d = r.exceptionDetails;
      throw new Error('evaluate failed: ' + ((d.exception && d.exception.description) || d.text) + '\n' + expression.slice(0, 300));
    }
    return r.result.value;
  }
  async function waitFor(expression, timeout = 10000, interval = 80) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      try { if (await evaluate(expression)) return true; } catch {}
      await new Promise(r => setTimeout(r, interval));
    }
    return false;
  }
  async function screenshot(file) {
    const r = await call('Page.captureScreenshot', { format: 'png', fromSurface: true });
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    return file;
  }
  async function key(code, key, opts = {}) {
    const vk = opts.vk || (code.startsWith('Key') ? code.charCodeAt(3) : 0);
    const base = { code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk };
    await call('Input.dispatchKeyEvent', Object.assign({ type: 'keyDown', modifiers: opts.modifiers || 0 }, base));
    await new Promise(r => setTimeout(r, opts.hold || 60));
    await call('Input.dispatchKeyEvent', Object.assign({ type: 'keyUp' }, base));
  }
  async function keyDown(code, key, opts = {}) {
    const vk = opts.vk || (code.startsWith('Key') ? code.charCodeAt(3) : 0);
    await call('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: opts.modifiers || 0 });
  }
  async function keyUp(code, key, opts = {}) {
    const vk = opts.vk || (code.startsWith('Key') ? code.charCodeAt(3) : 0);
    await call('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: opts.modifiers || 0 });
  }
  async function mouseMove(x, y) { await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 }); }
  async function mouseDown(x, y, button = 'left') { await call('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons: button === 'left' ? 1 : 2, clickCount: 1 }); }
  async function mouseUp(x, y, button = 'left') { await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount: 1 }); }
  async function click(x, y) { await mouseMove(x, y); await mouseDown(x, y); await new Promise(r => setTimeout(r, 50)); await mouseUp(x, y); }
  async function close() {
    try { await call('Browser.close'); } catch {}
    try { ws.close(); } catch {}
    await new Promise(r => setTimeout(r, 300));
    try { spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }

  await call('Page.enable'); await call('Runtime.enable'); await call('Log.enable');
  await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  return { call, on, evaluate, waitFor, screenshot, key, keyDown, keyUp, mouseMove, mouseDown, mouseUp, click, close, consoleLogs, errors, port, proc };
}

export function fileUrl(p) { return 'file:///' + path.resolve(p).replace(/\\/g, '/'); }
