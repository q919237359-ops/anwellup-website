/* Add a reviewed equipment category to the existing local brief. Never sends an enquiry. */
(function () {
  'use strict';
  const names = {
    'AW-EQP-LINE-01': 'Automatic Aluminium Container Production Line',
    'AW-EQP-MOULD-01': 'Aluminium Container Mould Solutions',
    'AW-EQP-COLLECT-01': 'Automatic Collection Equipment'
  };
  const key = 'anwellup-wordpress-brief-v1';
  document.querySelectorAll('[data-aw-equipment]').forEach(link => {
    link.addEventListener('click', function (event) {
      if (event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const sku = link.getAttribute('data-aw-equipment');
      if (!Object.hasOwn(names, sku)) return;
      try {
        const old = localStorage.getItem(key) || '';
        const line = sku + ' — ' + names[sku];
        if (!old.includes(sku)) {
          const appended = old + (old.trim() ? '\n\n' : '') + 'Equipment enquiry: ' + line + '\nTarget container / output / destination: to confirm.';
          if (appended.length > 12000) throw new Error('Brief full');
          localStorage.setItem(key, appended);
          if (localStorage.getItem(key) !== appended) throw new Error('Storage unavailable');
        }
      } catch {
        event.preventDefault();
        let note = link.parentElement.querySelector('[data-aw-equipment-status]');
        if (!note) { note = document.createElement('p'); note.setAttribute('data-aw-equipment-status',''); note.setAttribute('role','status'); link.insertAdjacentElement('afterend',note); }
        note.textContent = 'Your existing brief was kept. Copy ' + sku + ' into the contact form to discuss this equipment. ';
        const fallback = document.createElement('a'); fallback.href='/contact/#rfq'; fallback.textContent='Open contact form'; note.append(fallback);
      }
    });
  });
})();
