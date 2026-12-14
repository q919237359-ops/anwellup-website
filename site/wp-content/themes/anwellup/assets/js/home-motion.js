(function () {
  'use strict';

  function boot() {
    var root = document.documentElement;
    var home = document.querySelector('.aw-home-main');
    if (!root || !home) return;

    // Loading the same enhancement twice must not duplicate observers or listeners.
    if (window.__anwellupHomeMotion) window.__anwellupHomeMotion.destroy();

    var activeCleanup = null;
    var lifetimeCleanup = [];
    var destroyed = false;
    var suspended = false;
    var sharedFrame = 0;
    var imageUpdater = null;
    var header = document.querySelector('.aw-header-part');
    var headerEnabled = false;
    var headerObserver = null;
    var headerNeedsMeasure = true;
    var headerHeight = null;
    var motionAvailable = false;
    var reducedMotion = null;
    var desktopMotion = null;
    var wheelStep = null;
    var wheelCleanup = null;
    var cancelWheel = function () {};

    function showDefault() {
      root.classList.remove('aw-motion-ready');
      home.querySelectorAll('.aw-reveal').forEach(function (element) {
        element.classList.remove('aw-reveal', 'is-visible', 'aw-motion-instant');
        element.style.removeProperty('--aw-reveal-delay');
      });
      home.querySelectorAll('.aw-motion-piece').forEach(function (element) {
        element.classList.remove('aw-motion-piece', 'aw-motion-text', 'aw-motion-image');
        element.style.removeProperty('--aw-piece-delay');
      });
      home.querySelectorAll('.aw-editorial-image img').forEach(function (image) {
        image.style.removeProperty('--aw-image-shift');
      });
    }

    function stopEffects() {
      if (activeCleanup) activeCleanup();
      activeCleanup = null;
      showDefault();
    }

    function watchMedia(query, callback) {
      if (typeof query.addEventListener === 'function') {
        query.addEventListener('change', callback);
        return function () { query.removeEventListener('change', callback); };
      }
      if (typeof query.addListener === 'function') {
        query.addListener(callback);
        return function () { query.removeListener(callback); };
      }
      return function () {};
    }

    // Wheel damping, header state, and image motion share one animation frame.
    function flushFrame(timestamp) {
      sharedFrame = 0;
      if (destroyed || suspended) return;
      var wheelContinues = false;
      try { if (wheelStep) wheelContinues = wheelStep(timestamp); }
      catch (error) { stopWheelSmoothing(); }
      try { updateHeader(); } catch (error) { stopHeader(); }
      if (imageUpdater) guarded(imageUpdater);
      if (wheelContinues) scheduleFrame();
    }

    function scheduleFrame() {
      if (destroyed || suspended || document.hidden || sharedFrame) return;
      sharedFrame = window.requestAnimationFrame(flushFrame);
    }

    function measureOnNextFrame() {
      headerNeedsMeasure = true;
      scheduleFrame();
    }

    function updateHeader() {
      if (!headerEnabled || !header) return;
      var wasImmersive = root.classList.contains('aw-header-immersive');
      var scrollTop = window.scrollY || window.pageYOffset || 0;
      if (scrollTop <= 24) root.classList.add('aw-header-immersive');
      else if (scrollTop >= 72) root.classList.remove('aw-header-immersive');
      if (wasImmersive !== root.classList.contains('aw-header-immersive')) headerNeedsMeasure = true;
      if (headerNeedsMeasure) {
        var height = Math.ceil(header.getBoundingClientRect().height);
        if (!Number.isFinite(height) || height <= 0) throw new Error('Header measurement unavailable');
        if (height !== headerHeight) root.style.setProperty('--aw-header-height', height + 'px');
        headerHeight = height;
        headerNeedsMeasure = false;
      }
    }

    function stopHeader() {
      headerEnabled = false;
      if (headerObserver) headerObserver.disconnect();
      headerObserver = null;
      headerHeight = null;
      root.classList.remove('aw-header-immersive');
      root.style.removeProperty('--aw-header-height');
    }

    function startHeader() {
      if (!header || destroyed || suspended) return;
      headerEnabled = true;
      headerNeedsMeasure = true;
      try {
        updateHeader();
        if (typeof window.ResizeObserver === 'function') {
          try {
            headerObserver = new window.ResizeObserver(measureOnNextFrame);
            headerObserver.observe(header);
          } catch (error) {
            // Window resize remains a complete fallback for this optional observer.
            if (headerObserver) headerObserver.disconnect();
            headerObserver = null;
          }
        }
      } catch (error) { stopHeader(); }
    }

    function listenForLifetime(target, event, callback, options) {
      target.addEventListener(event, callback, options);
      lifetimeCleanup.push(function () { target.removeEventListener(event, callback, options); });
    }

    function suspend() {
      suspended = true;
      cancelWheel();
      stopEffects();
      stopHeader();
      if (sharedFrame) window.cancelAnimationFrame(sharedFrame);
      sharedFrame = 0;
    }

    function resume(event) {
      if (!event.persisted || destroyed) return;
      suspended = false;
      startHeader();
      if (motionAvailable) synchronize();
      scheduleFrame();
    }

    function destroy() {
      destroyed = true;
      stopWheelSmoothing();
      stopEffects();
      stopHeader();
      if (sharedFrame) window.cancelAnimationFrame(sharedFrame);
      sharedFrame = 0;
      lifetimeCleanup.forEach(function (cleanup) { cleanup(); });
      lifetimeCleanup = [];
      if (window.__anwellupHomeMotion === controller) delete window.__anwellupHomeMotion;
    }

    var controller = { destroy: destroy };
    window.__anwellupHomeMotion = controller;
    showDefault();

    // Header enhancement can run even if reveal APIs or motion preferences are unavailable.
    if (typeof window.requestAnimationFrame !== 'function' ||
        typeof window.cancelAnimationFrame !== 'function') return;
    startHeader();
    listenForLifetime(window, 'scroll', scheduleFrame, { passive: true });
    listenForLifetime(window, 'resize', function () {
      cancelWheel();
      measureOnNextFrame();
    }, { passive: true });
    listenForLifetime(document, 'visibilitychange', function () {
      if (document.hidden) {
        cancelWheel();
        if (sharedFrame) window.cancelAnimationFrame(sharedFrame);
        sharedFrame = 0;
      } else scheduleFrame();
    });
    listenForLifetime(window, 'pagehide', suspend);
    listenForLifetime(window, 'pageshow', resume);

    // Each enhancement can fall back without disabling the independent header.
    if (typeof window.matchMedia !== 'function') return;

    reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    desktopMotion = window.matchMedia('(hover: hover) and (min-width: 900px) and (prefers-reduced-motion: no-preference)');
    try { wheelCleanup = createWheelSmoothing(); } catch (error) { stopWheelSmoothing(); }
    if (typeof window.IntersectionObserver !== 'function') return;
    motionAvailable = true;

    function stopWheelSmoothing() {
      if (wheelCleanup) wheelCleanup();
      wheelCleanup = null;
      wheelStep = null;
      cancelWheel = function () {};
      root.classList.remove('aw-wheel-smoothing');
    }

    function createWheelSmoothing() {
      if (typeof window.scrollTo !== 'function' || typeof window.getComputedStyle !== 'function') return null;
      var query = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 900px) and (prefers-reduced-motion: no-preference)');
      var listeners = [];
      var active = false;
      var position = 0;
      var target = 0;
      var expected = 0;
      var lastTime = 0;
      var carry = 0;
      var protectedSelector = 'form, input, textarea, select, button, iframe, embed, object, dialog, ' +
        '[contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="spinbutton"], ' +
        '[role="slider"], [role="listbox"], [role="combobox"], [role="menu"], [role="menubar"], ' +
        '[role="dialog"], .wp-block-navigation, #wpadminbar, [data-aw-native-scroll]';

      function clamp(value, low, high) { return Math.max(low, Math.min(high, value)); }
      function viewportHeight() { return window.innerHeight || root.clientHeight; }
      function maximum() {
        return Math.max(0, (document.scrollingElement || root).scrollHeight - viewportHeight());
      }
      function scrollTop() { return window.scrollY || window.pageYOffset || 0; }
      function cancel() {
        active = false;
        lastTime = 0;
        carry = 0;
        root.classList.remove('aw-wheel-smoothing');
      }
      function parent(element) {
        if (element.parentElement) return element.parentElement;
        var tree = element.getRootNode && element.getRootNode();
        return tree && tree.host;
      }
      function nativeContext(element, overflow) {
        while (element instanceof Element) {
          if (element.matches(protectedSelector)) return true;
          if (overflow && element !== root && element !== document.body && element !== document.scrollingElement) {
            var style = window.getComputedStyle(element);
            // Leave the entire nested scroller to the browser, including its edges.
            if (/(auto|scroll|overlay)/.test(style.overflowY + ' ' + style.overflowX)) return true;
          }
          element = parent(element);
        }
        return false;
      }
      function blocked() {
        var modal = document.querySelector('dialog[open], .wp-block-navigation__responsive-container.is-menu-open, [role="dialog"][aria-modal="true"]:not([aria-hidden="true"])');
        if (modal && modal.getClientRects().length) return true;
        return [root, document.body].some(function (element) {
          return element && /^(hidden|clip)$/.test(window.getComputedStyle(element).overflowY);
        });
      }
      function enabled() {
        return !destroyed && !suspended && !document.hidden && query.matches && !reducedMotion.matches && !blocked();
      }
      function wheel(event) {
        try {
          if (event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey || event.shiftKey ||
              !Number.isFinite(event.deltaY) || !event.deltaY || event.deltaX || event.deltaMode === 2 || !enabled()) {
            cancel();
            return;
          }
          var path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
          var focused = document.activeElement;
          while (focused && focused.shadowRoot && focused.shadowRoot.activeElement) focused = focused.shadowRoot.activeElement;
          if (path.some(function (element) { return nativeContext(element, true); }) || nativeContext(focused, false)) {
            cancel();
            return;
          }
          var actual = scrollTop();
          var limit = maximum();
          if (active && Math.abs(actual - expected) > 1.5) cancel();
          var delta = event.deltaY;
          if (event.deltaMode === 1) {
            var lineHeight = event.target instanceof Element ? parseFloat(window.getComputedStyle(event.target).lineHeight) : 0;
            delta *= Number.isFinite(lineHeight) && lineHeight > 0 ? lineHeight : 16;
          }
          var inputLimit = Math.min(240, viewportHeight() / 2);
          delta = clamp(delta, -inputLimit, inputLimit);
          // Reversal responds immediately instead of first exhausting old momentum.
          if (active && delta * (target - position) < 0) target = position;
          var pendingLimit = Math.min(480, viewportHeight() * 0.75);
          var nextTarget = clamp((active ? target : actual + carry) + delta,
            Math.max(0, actual - pendingLimit), Math.min(limit, actual + pendingLimit));
          if ((delta < 0 && actual <= 0) || (delta > 0 && actual >= limit) || !limit) {
            cancel();
            return;
          }
          event.preventDefault();
          if (!event.defaultPrevented) { cancel(); return; }
          if (!active) {
            position = actual;
            expected = actual;
            lastTime = 0;
          }
          target = nextTarget;
          carry = 0;
          active = true;
          root.classList.add('aw-wheel-smoothing');
          scheduleFrame();
        } catch (error) { stopWheelSmoothing(); }
      }
      function step(timestamp) {
        if (!active) return false;
        if (!enabled() || Math.abs(scrollTop() - expected) > 1.5) { cancel(); return false; }
        var limit = maximum();
        target = clamp(target, 0, limit);
        position = clamp(position, 0, limit);
        var elapsed = lastTime ? clamp(timestamp - lastTime, 1, 40) : 1000 / 60;
        lastTime = timestamp;
        var remaining = target - position;
        var finished = Math.abs(remaining) <= 0.5;
        position = finished ? target : position + remaining * (1 - Math.exp(-elapsed / 120));
        // Explicit instant writes avoid stacking CSS/native smooth scrolling.
        window.scrollTo({ left: window.scrollX || 0, top: position, behavior: 'instant' });
        expected = scrollTop();
        if (Math.abs(expected - position) > 1.5) { cancel(); return false; }
        if (finished) {
          active = false;
          lastTime = 0;
          // Keep subpixel input if the browser rounds scroll offsets to pixels.
          carry = Math.abs(target - expected) <= 1 ? target - expected : 0;
          root.classList.remove('aw-wheel-smoothing');
        }
        return active;
      }
      function listen(targetElement, name, callback, options) {
        targetElement.addEventListener(name, callback, options);
        listeners.push(function () { targetElement.removeEventListener(name, callback, options); });
      }
      function cleanup() {
        cancel();
        listeners.forEach(function (remove) { remove(); });
        if (wheelStep === step) wheelStep = null;
      }
      try {
        cancelWheel = cancel;
        wheelStep = step;
        listen(window, 'wheel', wheel, { passive: false });
        listen(document, 'pointerdown', cancel, { capture: true, passive: true });
        listen(document, 'touchstart', cancel, { capture: true, passive: true });
        listen(document, 'keydown', cancel, { capture: true });
        listen(document, 'focusin', cancel, { capture: true });
        listen(document, 'click', cancel, { capture: true, passive: true });
        listen(window, 'blur', cancel);
        listen(window, 'hashchange', cancel);
        listen(window, 'popstate', cancel);
        listeners.push(watchMedia(query, cancel));
        return cleanup;
      } catch (error) { cleanup(); throw error; }
    }

    function guarded(task) {
      try { task(); } catch (error) { stopEffects(); }
    }

    function createEffects() {
      var observer = null;
      var listeners = [];
      var stopped = false;
      var selector = [
        '.aw-product-card', '.aw-category-card', '.aw-guide-card',
        '.aw-route-row', '.aw-editorial-image'
      ].join(', ');
      var candidates = Array.from(home.querySelectorAll(selector));
      // Avoid nesting a second reveal inside an already enhanced image/card.
      var targets = candidates.filter(function (element) {
        return !candidates.some(function (parent) { return parent !== element && parent.contains(element); });
      });
      var editorialImages = Array.from(home.querySelectorAll('.aw-editorial-image img'));
      var groups = new Map();
      var piecesByTarget = new Map();

      function addPieces(target) {
        var pieces = [];
        function consider(element) {
          if (element.matches('figure, img') || (element.matches('a') && element.querySelector('img'))) {
            pieces.push({ element: element, role: 'aw-motion-image' });
          }
        }
        // Text and actions stay immediately readable. Only pictures receive
        // a child transition; route rows use the small group translation.
        Array.from(target.children).forEach(function (child) {
          consider(child);
        });
        pieces = pieces.filter(function (piece) {
          return !pieces.some(function (parent) {
            return parent.element !== piece.element && parent.element.contains(piece.element);
          });
        });
        pieces.forEach(function (piece, index) {
          piece.element.classList.add('aw-motion-piece', piece.role);
          piece.element.style.setProperty('--aw-piece-delay', Math.min(index * 60, 240) + 'ms');
        });
        piecesByTarget.set(target, pieces);
      }

      function listen(target, event, callback, options) {
        target.addEventListener(event, callback, options);
        listeners.push(function () { target.removeEventListener(event, callback, options); });
      }

      function reveal(element, immediate, focused) {
        if (stopped) return;
        if (immediate) element.style.setProperty('--aw-reveal-delay', '0ms');
        if (focused) {
          element.classList.add('aw-motion-instant');
          (piecesByTarget.get(element) || []).forEach(function (piece) {
            piece.element.style.setProperty('--aw-piece-delay', '0ms');
          });
        }
        element.classList.add('is-visible');
        if (observer) observer.unobserve(element);
      }

      function clearShifts() {
        editorialImages.forEach(function (image) { image.style.removeProperty('--aw-image-shift'); });
      }

      function clamp(value, minimum, maximum) {
        return Math.max(minimum, Math.min(maximum, value));
      }

      function updateImages() {
        if (stopped || !desktopMotion.matches || reducedMotion.matches) {
          clearShifts();
          return;
        }
        var viewport = window.innerHeight || root.clientHeight;
        editorialImages.forEach(function (image) {
          var figure = image.closest('.aw-editorial-image');
          var bounds = figure.getBoundingClientRect();
          if (bounds.bottom < -24 || bounds.top > viewport + 24) return;
          var center = bounds.top + bounds.height / 2;
          var progress = clamp((viewport / 2 - center) / Math.max(1, (viewport + bounds.height) / 2), -1, 1);
          image.style.setProperty('--aw-image-shift', (12 * progress).toFixed(2) + 'px');
        });
      }

      function desktopChanged() {
        guarded(function () {
          if (desktopMotion.matches) scheduleFrame();
          else clearShifts();
        });
      }

      function cleanup() {
        if (stopped) return;
        stopped = true;
        if (observer) observer.disconnect();
        if (imageUpdater === updateImages) imageUpdater = null;
        listeners.forEach(function (remove) { remove(); });
        targets.forEach(function (element) {
          element.classList.remove('aw-reveal', 'is-visible', 'aw-motion-instant');
          element.style.removeProperty('--aw-reveal-delay');
        });
        piecesByTarget.forEach(function (pieces) {
          pieces.forEach(function (piece) {
            piece.element.classList.remove('aw-motion-piece', 'aw-motion-text', 'aw-motion-image');
            piece.element.style.removeProperty('--aw-piece-delay');
          });
        });
        clearShifts();
        root.classList.remove('aw-motion-ready');
      }

      try {
        observer = new window.IntersectionObserver(function (entries) {
          guarded(function () {
            entries.forEach(function (entry) {
              if (entry.isIntersecting) reveal(entry.target, false);
            });
          });
        }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });

        targets.forEach(function (element) {
          var group = element.closest('.aw-product-grid, .aw-category-grid, .aw-step-grid, .aw-guide-grid, .aw-route-list') || element.parentElement;
          var index = groups.get(group) || 0;
          groups.set(group, index + 1);
          element.classList.add('aw-reveal');
          element.style.setProperty('--aw-reveal-delay', Math.min(index * 60, 180) + 'ms');
          addPieces(element);
          var bounds = element.getBoundingClientRect();
          var viewport = window.innerHeight || root.clientHeight;
          // Already-passed content and initial visible cards stay immediately readable.
          if (bounds.top < viewport * 0.94) reveal(element, true);
          else observer.observe(element);
        });

        listen(home, 'focusin', function (event) {
          guarded(function () {
            var element = event.target instanceof Element ? event.target.closest('.aw-reveal') : null;
            if (element && home.contains(element)) reveal(element, true, true);
          });
        });
        listeners.push(watchMedia(desktopMotion, desktopChanged));
        imageUpdater = updateImages;

        root.classList.add('aw-motion-ready');
        scheduleFrame();
        return cleanup;
      } catch (error) {
        cleanup();
        throw error;
      }
    }

    function synchronize() {
      stopEffects();
      if (!destroyed && !suspended && !reducedMotion.matches) {
        try { activeCleanup = createEffects(); } catch (error) { showDefault(); }
      }
    }

    lifetimeCleanup.push(watchMedia(reducedMotion, synchronize));
    synchronize();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
