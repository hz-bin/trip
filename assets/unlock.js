(async function () {
  'use strict';
  const node = document.getElementById('tm-data');
  const { origin, release, id } = JSON.parse(node.textContent);
  const base = document.body.dataset.assetBase;
  const storageKey = 'travelmap.g3.' + release;
  const shell = document.body.firstElementChild;
  shell.style.setProperty('display', 'none', 'important');
  const gate = document.createElement('main');
  gate.style.cssText = 'min-height:100dvh;display:grid;place-items:center;background:#f5f6f8;padding:20px';
  gate.innerHTML = `<form style="width:min(100%,380px);padding:32px 24px;background:white;border-radius:20px;box-shadow:0 12px 48px #192d2a12;text-align:center">
    <strong style="color:#0b7c6c;font-size:18px">TravelMap</strong>
    <h1 style="font-size:24px;margin:20px 0 8px">私人旅行地图</h1>
    <label for="code">请输入 6 位临时密码</label>
    <input id="code" required type="password" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" style="width:100%;height:48px;margin:18px 0 12px;border:1px solid #ccd8d6;border-radius:12px;text-align:center;letter-spacing:5px;font-size:22px">
    <button class="btn btn-primary" style="width:100%;height:48px">查看行程</button>
    <p role="alert" style="margin-top:14px;font-size:14px;color:#a52a2a"></p>
    <small class="muted">仅在此标签页保留授权 · 版本 ${release.slice(0, 8)}</small>
  </form>`;
  const form = gate.querySelector('form');
  const input = form.querySelector('input');
  const button = form.querySelector('button');
  const message = form.querySelector('p');
  function showGate() { if (!gate.isConnected) document.body.append(gate); }
  function lock() {
    sessionStorage.removeItem(storageKey);
    location.replace(base + 'index.html');
  }
  if (!crypto.subtle || !/^https?:$/.test(location.protocol)) {
    showGate();
    button.disabled = true;
    message.textContent = '请通过 HTTPS 或本机 localhost 访问。';
    return;
  }
  try { sessionStorage.getItem(storageKey); } catch {
    showGate();
    button.disabled = true;
    message.textContent = '请允许浏览器使用会话存储后刷新。';
    return;
  }
  async function decrypt(key, path, prefix = '') {
    const response = await fetch(prefix + path + '.enc', { cache: 'no-store' });
    if (!response.ok) throw Error('文件不可用');
    const bytes = new Uint8Array(await response.arrayBuffer());
    const secret = await crypto.subtle.importKey('raw', Uint8Array.from(atob(key), c => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']);
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: new TextEncoder().encode(path) }, secret, bytes.subarray(12));
  }
  const decode = bytes => JSON.parse(new TextDecoder().decode(bytes));
  function installImages(key) {
    const cache = new Map();
    const observer = new MutationObserver(() => {
      for (const img of document.querySelectorAll('img[data-encrypted-ticket]')) {
        const path = img.dataset.encryptedTicket;
        delete img.dataset.encryptedTicket;
        if (!cache.has(path)) {
          const mime = 'image/' + path.split('.').pop().replace('jpg', 'jpeg');
          cache.set(path, decrypt(key, path).then(bytes => URL.createObjectURL(new Blob([bytes], {type: mime}))));
        }
        cache.get(path).then(url => { img.src = url; }).catch(() => {
          cache.delete(path);
          img.alt = '票根加载失败，请重新打开';
        });
      }
    });
    observer.observe(document.body, {childList:true, subtree:true});
  }
  async function open(grant) {
    const {keys, expires} = grant;
    let data;
    if (id) {
      const key = keys.find(k => k.id === id);
      if (!key) { location.replace(base + 'index.html'); return; }
      const {detail, meta} = decode(await decrypt(key.data, 'detail'));
      data = detail;
      document.title = document.querySelector('.trip-name-text').textContent = detail.trip.name;
      document.querySelector('.trip-meta').innerHTML = meta;
      if (key.ticket) installImages(key.ticket);
      else for (const route of data.routes) route.ticket_images = [];
      data.encryptedTickets = true;
    } else {
      const results = await Promise.all(keys.map(async k => decode(await decrypt(k.data, 'summary', './' + encodeURIComponent(k.id) + '/'))));
      data = {trips: results.map(r => r.summary), style_url: results[0].style_url};
      shell.querySelector('h1 span').textContent = '(' + results.length + ')';
      const exit = document.createElement('button');
      exit.className = 'btn-text';
      exit.textContent = '退出查看';
      exit.onclick = lock;
      shell.querySelector('h1').parentElement.append(exit);
      exit.style.marginLeft = 'auto';
    }
    if (Date.now() >= expires) { lock(); return; }
    setTimeout(lock, expires - Date.now());
    const check = () => { if (Date.now() >= expires || !sessionStorage.getItem(storageKey)) lock(); };
    addEventListener('pageshow', check);
    document.addEventListener('visibilitychange', check);
    node.textContent = JSON.stringify(data);
    gate.remove();
    shell.style.removeProperty('display');
    if (!id) shell.style.display = 'flex';
    const script = document.createElement('script');
    script.src = base + 'assets/app.js';
    document.body.append(script);
  }
  async function start(grant) {
    button.disabled = true;
    try {
      if (!grant) {
        message.textContent = '正在验证…';
        const response = await fetch(origin + '/redeem', {
          method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store',
          headers: {'Content-Type':'application/json'}, body: JSON.stringify({release, code:input.value}),
          signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) {
          message.textContent = response.status === 429 ? '尝试过于频繁，请稍后重试。' : response.status >= 500 ? '验证服务暂不可用。' : '密码无效、已过期或次数已用完。';
          return false;
        }
        grant = await response.json();
        sessionStorage.setItem(storageKey, JSON.stringify(grant));
      }
      await open(grant);
      return true;
    } catch {
      message.textContent = grant ? '数据加载失败，请刷新重试，无需重新输入。' : '无法连接验证服务，请检查网络。';
      return false;
    } finally { button.disabled = false; }
  }
  form.onsubmit = e => { e.preventDefault(); if (!button.disabled) start(); };
  const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
  if (saved?.expires > Date.now()) {
    // 本标签页已解锁：不显示密码框，直接解密；失败再回落到密码框
    const loading = document.createElement('p');
    loading.textContent = '正在打开…';
    loading.style.cssText = 'margin:0;min-height:100dvh;display:grid;place-items:center;color:#526866;font:14px system-ui,sans-serif;background:#f5f6f8';
    document.body.append(loading);
    const opened = await start(saved);
    loading.remove();
    if (!opened) showGate();
  } else {
    sessionStorage.removeItem(storageKey);
    showGate();
  }
})();
