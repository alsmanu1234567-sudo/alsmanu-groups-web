(() => {
  'use strict';
  let promptEvent = null;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  function updateInstalled() { document.documentElement.classList.toggle('pwa-standalone', standalone()); }
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); promptEvent = event; });
  window.addEventListener('appinstalled', () => { promptEvent = null; document.documentElement.classList.add('pwa-standalone'); });
  function instructions() {
    if (document.getElementById('pwa-install-help')) return;
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const panel = document.createElement('div');
    panel.id = 'pwa-install-help';
    panel.innerHTML = `<div role="dialog" aria-modal="true" aria-labelledby="pwa-help-title"><h2 id="pwa-help-title">📲 تثبيت لوحة البوت</h2><p>${ios ? 'افتح الموقع في Safari، ثم اضغط زر المشاركة واختر «إضافة إلى الشاشة الرئيسية».' : 'افتح قائمة المتصفح ⋮ واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'}</p><p class="pwa-note">التطبيق يحتاج إنترنت والبوت شغالاً. قد يطلب تسجيل الدخول على الجهاز أول مرة.</p><button type="button" data-pwa-close>تمام</button></div>`;
    document.body.appendChild(panel);
    const close = () => panel.remove();
    panel.querySelector('[data-pwa-close]').addEventListener('click', close);
    panel.addEventListener('click', event => { if (event.target === panel) close(); });
    panel.querySelector('[data-pwa-close]').focus();
  }
  document.addEventListener('click', async event => {
    if (!event.target.closest?.('[data-install-app]')) return;
    if (!promptEvent) { instructions(); return; }
    const selected = promptEvent;
    promptEvent = null;
    try { await selected.prompt(); await selected.userChoice; } catch { instructions(); }
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') document.getElementById('pwa-install-help')?.remove(); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', event => {
    if (event.data?.type === 'private-chat-notification' && typeof window.selectTab === 'function') window.selectTab('chats');
  });
  updateInstalled();
  const display = matchMedia('(display-mode: standalone)');
  display.addEventListener?.('change', updateInstalled);
  window.addEventListener('load', () => {
    if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('./service-worker.js', {scope:'./',updateViaCache:'none'}).catch(() => {});
  }, {once:true});
})();
