(() => {
  const root = document.querySelector('.pw-shell');
  const sync = () => root.querySelectorAll('button[data-aw-add]').forEach(button => {
    const active = button.textContent.trim() === 'In RFQ list';
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-label',button.textContent+' · '+button.dataset.awAdd);
  });
  const observer = new MutationObserver(sync);
  observer.observe(root,{subtree:true,childList:true});
  sync();
})();
