/* HaloDesk embed: <script src="https://YOUR-SITE.netlify.app/widget.js" data-business="demo-dental" defer></script> */
(function () {
  'use strict';
  var script = document.currentScript;
  if (!script) return;
  var slug = script.getAttribute('data-business');
  if (!slug || !/^[a-z0-9-]{1,65}$/.test(slug)) return;
  var base = new URL(script.src).origin;
  var button = document.createElement('button');
  button.type = 'button';
  button.textContent = '✳ Chat with us';
  button.setAttribute('aria-label', 'Open AI receptionist');
  button.style.cssText = 'position:fixed;bottom:22px;right:22px;border:0;border-radius:999px;background:#554aff;color:#fff;padding:14px 22px;font:600 14px system-ui;box-shadow:0 12px 40px #19194a44;cursor:pointer;z-index:2147483646';
  var iframe = document.createElement('iframe');
  iframe.title = 'AI Receptionist';
  iframe.src = base + '/b/' + encodeURIComponent(slug) + '?embed=1';
  iframe.setAttribute('loading', 'lazy');
  iframe.style.cssText = 'position:fixed;bottom:82px;right:22px;width:min(390px,calc(100vw - 30px));height:min(650px,calc(100vh - 105px));border:1px solid #e5e5ed;border-radius:20px;box-shadow:0 16px 70px #15152b45;background:#fff;display:none;z-index:2147483645';
  button.addEventListener('click', function () {var open=iframe.style.display==='none'; iframe.style.display=open?'block':'none'; button.textContent=open?'× Close chat':'✳ Chat with us';});
  document.body.appendChild(iframe);document.body.appendChild(button);
}());
