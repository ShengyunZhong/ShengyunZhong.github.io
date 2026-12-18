// Click-to-copy email (sidebar and "contact me" links).
(function () {
  var addr = ['zhong.sheng', 'northeastern.edu'].join('@');
  var toast = document.getElementById('copy-toast');
  function show(msg, x, y) { toast.textContent = msg; var w = toast.offsetWidth || 280; x = Math.min(Math.max(x, w / 2 + 8), window.innerWidth - w / 2 - 8); y = Math.max(y, 56); toast.style.left = x + 'px'; toast.style.top = y + 'px'; toast.classList.add('show'); clearTimeout(show.t); show.t = setTimeout(function () { toast.classList.remove('show'); }, 1800); }
  function fallback() { var t = document.createElement('textarea'); t.value = addr; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} document.body.removeChild(t); return ok; }
  document.querySelectorAll('.copy-email').forEach(function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault();
      var x = e.clientX, y = e.clientY; if (!x && !y) { var r = el.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top; } var done = function () { show('Email copied: ' + addr, x, y); };
      if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(addr).then(done, function () { fallback() ? done() : show(addr, x, y); }); }
      else { fallback() ? done() : show(addr, x, y); }
    });
  });
})();
