// Static GitHub Pages frontend. No token or backend URL is committed here.
(() => {
  'use strict';
  const nativeFetch = window.fetch.bind(window);
  const NativeEventSource = window.EventSource;
  const baseKey = 'bot_web_api_origin';
  const tokenKey = 'fw_token';
  function apiOrigin(value) {
    try {
      const u = new URL(String(value));
      const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
      if (u.username || u.password || !(u.protocol === 'https:' || (local && u.protocol === 'http:' && location.protocol !== 'https:'))) return '';
      return u.origin;
    } catch { return ''; }
  }
  function currentOrigin() { return apiOrigin(sessionStorage.getItem(baseKey) || ''); }
  function apiUrl(value) {
    const text = String(value || '');
    if (!text.startsWith('/api/')) return text;
    const base = currentOrigin();
    return base ? base + text : '#';
  }
  window.BOT_API_URL = apiUrl;
  window.fetch = (input, init) => {
    if (typeof input !== 'string' || !input.startsWith('/api/')) return nativeFetch(input, init);
    const target = apiUrl(input);
    if (target === '#') return Promise.reject(new Error('أدخل رابط البوت الخاص أولاً من زر الاتصال بالسيرفر'));
    return nativeFetch(target, init);
  };
  if (NativeEventSource) {
    window.EventSource = class extends NativeEventSource {
      constructor(url, options) { super(apiUrl(url), options); }
    };
  }
  function panel() {
    if (document.getElementById('bot-connect-dialog')) return;
    const overlay = document.createElement('div');
    overlay.id = 'bot-connect-dialog';
    overlay.innerHTML = `<div class="bot-connect-card" role="dialog" aria-modal="true" aria-labelledby="bot-connect-title">
      <h2 id="bot-connect-title">🔗 الاتصال بسيرفر البوت</h2>
      <p>انسخ رابط الويب الكامل الخاص من ملف <b>رابط الويب اب الحالي.txt</b> في مجلد bol، ثم الصقه هنا.</p>
      <p class="bot-warning">الرابط يحتوي رمز دخول. لا تضع توكن تيليجرام هنا ولا تنشر الرابط أو الرمز في GitHub.</p>
      <form id="bot-connect-form"><label for="bot-connect-url">رابط البوت الخاص</label>
      <input id="bot-connect-url" type="password" dir="ltr" autocomplete="off" required placeholder="https://.../webapp?token=...">
      <button type="submit">اتصال</button></form><p id="bot-connect-result" role="status"></p>
      <p class="bot-hint">هذه المرحلة تستخدم الرابط يدوياً؛ التحديث التلقائي لعنوان السيرفر لم يُضف بعد.</p></div>`;
    const css = document.createElement('style');
    css.textContent = `#bot-connect-dialog{position:fixed;inset:0;z-index:999999;display:grid;place-items:center;padding:20px;background:#050a13eF;color:#edf3ff;font-family:system-ui;direction:rtl} .bot-connect-card{width:min(520px,100%);box-sizing:border-box;background:#141d30;border:1px solid #344865;border-radius:20px;padding:24px;box-shadow:0 20px 70px #0009;line-height:1.8}.bot-connect-card h2{margin:0 0 8px}.bot-connect-card p{font-size:14px;color:#bdcbe1}.bot-connect-card .bot-warning{color:#ffd18d}.bot-connect-card label{display:block}.bot-connect-card input{box-sizing:border-box;width:100%;padding:13px;border:1px solid #526986;border-radius:10px;background:#0b1220;color:white}.bot-connect-card button,#bot-change-server{border:0;border-radius:10px;background:#34d399;color:#052719;padding:11px 18px;font-weight:700;cursor:pointer}.bot-connect-card button{margin-top:14px}#bot-change-server{position:fixed;z-index:9999;bottom:12px;left:12px;box-shadow:0 4px 18px #0007}.bot-hint{font-size:12px!important}`;
    document.head.appendChild(css);document.body.appendChild(overlay);
    const input = overlay.querySelector('#bot-connect-url');
    const result = overlay.querySelector('#bot-connect-result');
    overlay.querySelector('#bot-connect-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      let u; try { u = new URL(input.value.trim()); } catch { result.textContent = 'الرابط غير صالح.'; return; }
      const origin = apiOrigin(u.href), token = u.searchParams.get('token') || '';
      if (!origin || !token || origin === location.origin) { result.textContent = 'أدخل رابط HTTPS للبوت كاملاً ومعه رمز الويب، وليس توكن تيليجرام.'; return; }
      result.textContent = 'جارٍ فحص الاتصال...';
      try {
        const response = await nativeFetch(origin + '/api/webapp/whoami', {headers:{'x-webapp-token':token},signal:AbortSignal.timeout(15000)});
        const data = await response.json();
        if (!response.ok || data.tokenValid !== true || !data.effectiveUid) throw new Error('الرابط أو رمز الويب غير صالح');
        sessionStorage.setItem(baseKey, origin);sessionStorage.setItem(tokenKey, token);
        input.value = '';
        location.reload();
      } catch (error) { result.textContent = 'تعذر الاتصال: ' + String(error?.message || error) + '. تأكد من تشغيل السيرفر والسماح باتصال الصفحة.'; }
    });
    input.focus();
  }
  function installUi() {
    const button = document.createElement('button');button.id='bot-change-server';button.type='button';button.textContent='🔗 تغيير اتصال السيرفر';
    button.addEventListener('click', () => { sessionStorage.removeItem(baseKey);sessionStorage.removeItem(tokenKey);panel(); });
    document.body.appendChild(button);
    if (!currentOrigin() || !sessionStorage.getItem(tokenKey)) panel();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',installUi,{once:true}); else installUi();
})();
