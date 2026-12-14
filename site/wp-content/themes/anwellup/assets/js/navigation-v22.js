/* Shared header color state; independent of optional homepage motion. */
(function () {
  'use strict';
  function init() {
    if (!document.querySelector('.aw-navigation-v21')) return;
    var root = document.documentElement;
    var frame = 0;
    function update() {
      frame = 0;
      var top = window.scrollY || 0;
      if (top >= 72) root.classList.add('aw-nav-scrolled');
      else if (top <= 24) root.classList.remove('aw-nav-scrolled');
    }
    function schedule() { if (!frame) frame = window.requestAnimationFrame(update); }
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('pageshow', schedule);
    window.addEventListener('pagehide', function () {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
    });
    update();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
