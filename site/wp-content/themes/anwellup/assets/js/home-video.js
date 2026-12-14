(() => {
  const hero = document.querySelector('.aw-video-hero');
  const frame = hero?.querySelector('.aw-video-background');
  const video = frame?.querySelector('video');
  if (!video || frame.dataset.awVideoReady) return;

  // This is a silent background. The poster is the complete static fallback.
  video.muted = true;
  video.defaultMuted = true;
  video.controls = false;
  video.playsInline = true;
  if (!('IntersectionObserver' in window) || typeof window.matchMedia !== 'function') return;
  frame.dataset.awVideoReady = 'true';

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const connection = navigator.connection;
  let visible = false;
  let pageActive = true;
  let failed = false;
  const mayPlay = () => visible && pageActive && !document.hidden && !failed && !reducedMotion.matches && !connection?.saveData;
  const showPoster = () => frame.classList.remove('is-video-active');
  const stop = () => { video.pause(); showPoster(); };
  const rejected = error => {
    // Leaving the viewport can abort a pending play request; that is reversible.
    if (error?.name === 'AbortError') return;
    failed = true;
    stop();
  };
  const sync = () => {
    if (!mayPlay()) { stop(); return; }
    if (!video.paused) return;
    try {
      const attempt = video.play();
      if (attempt?.catch) attempt.catch(rejected);
    } catch (error) { rejected(error); }
  };

  video.addEventListener('playing', () => {
    if (mayPlay()) frame.classList.add('is-video-active');
    else stop();
  });
  video.addEventListener('pause', showPoster);
  video.addEventListener('error', () => { failed = true; stop(); });
  new IntersectionObserver(entries => {
    visible = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.05);
    sync();
  }, { threshold: [0, 0.05] }).observe(hero);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => { pageActive = false; stop(); });
  window.addEventListener('pageshow', () => { pageActive = true; sync(); });
  if (typeof reducedMotion.addEventListener === 'function') reducedMotion.addEventListener('change', sync);
  else if (typeof reducedMotion.addListener === 'function') reducedMotion.addListener(sync);
  connection?.addEventListener?.('change', sync);
})();
