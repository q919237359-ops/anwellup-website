(function () {
  'use strict';
  const data = window.ANWELLUPCatalog;
  const search = window.AWCatalogSearch;
  if (!data || !search) return;
  const itemKey = 'anwellup-wordpress-rfq-v1';
  const briefKey = 'anwellup-wordpress-brief-v1';
  // The old selection is read-only. Recovery is always an explicit buyer action.
  const legacyKey = 'anwellup-rfq-v2';
  const legacyMarkerKey = 'anwellup-rfq-legacy-recovery-v1';
  const equipmentNames = {
    'AW-EQP-LINE-01': 'Automatic Aluminium Container Production Line',
    'AW-EQP-MOULD-01': 'Aluminium Container Mould Solutions',
    'AW-EQP-COLLECT-01': 'Automatic Collection Equipment'
  };
  const models = new Map();
  data.families.forEach(family => family.variants.forEach(variant => models.set(variant.sku, { family, variant })));
  let memoryItems = [];
  let memoryBrief = '';
  let storageAvailable = true;
  let clearedItems = [];
  let undoRemovedSku = null;
  const savedValues = new WeakMap();
  function read(key, fallback) { try { return localStorage.getItem(key) ?? fallback; } catch { storageAvailable = false; return fallback; } }
  function write(key, value) { try { localStorage.setItem(key, value); return true; } catch { storageAvailable = false; return false; } }
  const units = ['pieces', 'cases', 'boxes', 'rolls', 'kits'];
  function cleanItems(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    return value.filter(row => row && models.has(row.sku) && !seen.has(row.sku) && seen.add(row.sku)).map(row => ({
      sku: row.sku,
      quantity: Number.isSafeInteger(row.quantity) && row.quantity > 0 && row.quantity <= 1000000000 ? row.quantity : null,
      unit: units.includes(row.unit) ? row.unit : ''
    }));
  }
  try { memoryItems = cleanItems(JSON.parse(read(itemKey, '[]'))); } catch { memoryItems = []; }
  memoryBrief = read(briefKey, '').slice(0, 12000);
  function saveItems() { write(itemKey, JSON.stringify(memoryItems)); }
  function latestItems() {
    if (!storageAvailable) return memoryItems;
    const value = read(itemKey, '[]');
    if (!storageAvailable) return memoryItems;
    try { return cleanItems(JSON.parse(value)); } catch { return memoryItems; }
  }
  function latestBrief() { if (!storageAvailable) return memoryBrief; const value = read(briefKey, ''); return storageAvailable ? value.slice(0, 12000) : memoryBrief; }
  function changeItems(change) { memoryItems = cleanItems(change(latestItems())); saveItems(); updatePreview(); updateListState(); }
  function saveBrief(value) { memoryBrief = value.slice(0, 12000); write(briefKey, memoryBrief); updatePreview(); if (!storageAvailable) localStatus(storageNotice()); }
  function element(tag, text, className) { const el = document.createElement(tag); if (text !== undefined) el.textContent = text; if (className) el.className = className; return el; }
  function localStatus(message) { document.querySelectorAll('[data-aw-draft-status], [data-aw-rfq-status]').forEach(el => { el.textContent = message; }); }
  function storageNotice() { return storageAvailable ? 'Saved in this browser. No enquiry has been sent.' : 'Browser storage is unavailable; this draft is held only for this page session. Download a copy. No enquiry has been sent.'; }
  function contactDraftLinks(text, hasDraft) {
    const encode = value => encodeURIComponent(String(value).replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g, character => character.length === 2 ? character : '\uFFFD'));
    const email = String(data.contact.email || '').trim();
    const number = String(data.contact.whatsappNumber || '').replace(/\D/g, '');
    const general = 'Hello ANWELLUP, I would like to discuss food packaging for my business.';
    const manual = 'Hello ANWELLUP, I have prepared an RFQ brief. I will paste the full brief below or attach the downloaded text file before sending.';
    // A conservative handoff size avoids silently truncating drafts in mail apps
    // or external-app links. The complete draft remains available to copy/download.
    const maxURLLength = 1800;
    const subject = encode(hasDraft ? 'ANWELLUP packaging RFQ' : 'ANWELLUP packaging enquiry');
    const body = hasDraft ? text : general;
    const emailBase = 'mailto:' + encode(email).replace(/%40/g, '@') + '?subject=' + subject + '&body=';
    const whatsappBase = 'https://wa.me/' + number + '?text=';
    const result = {};
    for (const [channel, base] of [['email', emailBase], ['whatsapp', whatsappBase]]) {
      const format = value => channel === 'email' ? value.replace(/\r\n?|\n/g, '\r\n') : value;
      const full = base + encode(format(body));
      const needsCopy = hasDraft && full.length > maxURLLength;
      result[channel] = { href: needsCopy ? base + encode(format(manual)) : full, needsCopy, includesFullBrief: hasDraft && !needsCopy };
    }
    return result;
  }
  function updateContactGuidance(section, text) {
    const hasDraft = Boolean(memoryItems.length || memoryBrief.trim());
    const links = contactDraftLinks(text, hasDraft);
    const note = section.querySelector('[data-aw-share-note]');
    if (note) {
      const manualChannels = ['email', 'whatsapp'].filter(channel => links[channel].needsCopy).map(channel => channel === 'email' ? 'email' : 'WhatsApp');
      const message = manualChannels.length
        ? `Your full brief is too long to prefill safely in ${manualChannels.join(' and ')}. Copy the brief above, or download it, then paste or attach it before sending. Only a reminder will be prefilled in those apps.`
        : hasDraft ? 'Your complete RFQ brief will be included. Review the message in your email or WhatsApp app, then send it when ready.' : 'No models or order brief yet. You can still open email or WhatsApp for a general enquiry.';
      if (note.textContent !== message) note.textContent = message;
    }
    return links;
  }
  function openContactDraft(channel, href) {
    // Measurement is optional and must never block a buyer's chosen contact app.
    try {
      if (['anwellup.com', 'www.anwellup.com'].includes(window.location.hostname) && typeof window.gtag === 'function') window.gtag('event', channel === 'email' ? 'email_click' : 'whatsapp_click', { location: location.pathname, source: 'rfq' });
    } catch {}
    if (channel === 'email') window.location.assign(href);
    else window.open(href, '_blank', 'noopener,noreferrer');
  }
  function updatePreview() {
    const text = buildBrief();
    document.querySelectorAll('[data-aw-preview]').forEach(el => { el.value = text; });
    document.querySelectorAll('[data-aw-rfq]').forEach(section => updateContactGuidance(section, text));
  }
  function updateListState() {
    document.querySelectorAll('[data-aw-rfq-count]').forEach(el => { el.textContent = String(memoryItems.length); });
    document.querySelectorAll('[data-aw-add]').forEach(button => { button.textContent = memoryItems.some(item => item.sku === button.dataset.awAdd) ? 'In RFQ list' : 'Add to RFQ'; });
    document.querySelectorAll('[data-aw-undo]').forEach(button => { button.hidden = !clearedItems.length; button.textContent = undoRemovedSku ? 'Undo remove' : 'Undo clear'; });
  }
  function syncVisibleDraft(section) {
    let invalid = null;
    const edits = new Map();
    section.querySelectorAll('[data-aw-rfq-sku]').forEach(row => {
      const item = {};
      const input = row.querySelector('[data-aw-quantity]'); const select = row.querySelector('[data-aw-unit]');
      const number = Number(input.value);
      let quantity = null;
      if (input.validity && input.validity.badInput) { input.setCustomValidity('Enter a whole number between 1 and 1,000,000,000.'); invalid = invalid || input; }
      else if (!input.value) input.setCustomValidity('');
      else if (Number.isSafeInteger(number) && number > 0 && number <= 1000000000) { quantity = number; input.setCustomValidity(''); }
      else { input.setCustomValidity('Enter a whole number between 1 and 1,000,000,000.'); invalid = invalid || input; }
      if (input.value !== savedValues.get(input)) item.quantity = quantity;
      if (select.value !== savedValues.get(select)) item.unit = units.includes(select.value) ? select.value : '';
      savedValues.set(input, input.value); savedValues.set(select, select.value);
      edits.set(row.dataset.awRfqSku, item);
    });
    changeItems(items => items.map(item => ({ ...item, ...edits.get(item.sku) })));
    const brief = section.querySelector('[data-aw-brief]');
    if (brief.value !== savedValues.get(brief)) saveBrief(brief.value);
    else { memoryBrief = latestBrief(); brief.value = memoryBrief; updatePreview(); }
    savedValues.set(brief, brief.value);
    if (invalid) { invalid.reportValidity(); return false; }
    return true;
  }
  function renderRfq(restoreFocus = true) {
    memoryBrief = latestBrief();
    document.querySelectorAll('[data-aw-rfq]').forEach(section => {
      const active = document.activeElement;
      const focusedRow = active && active.closest ? active.closest('[data-aw-rfq-sku]') : null;
      const focusedSku = focusedRow && section.contains(focusedRow) ? focusedRow.dataset.awRfqSku : null;
      const focusedField = focusedSku && ['awQuantity', 'awUnit', 'awRemove'].find(key => Object.hasOwn(active.dataset, key));
      const container = section.querySelector('[data-aw-rfq-items]'); container.replaceChildren();
      if (!memoryItems.length) container.append(element('p', 'Your local RFQ list is empty. Choose exact models from the catalogue.', 'aw-rfq-empty'));
      memoryItems.forEach(item => {
        const { family, variant } = models.get(item.sku);
        const row = element('article', undefined, 'aw-rfq-item'); row.dataset.awRfqSku = item.sku;
        const title = element('a', `${item.sku} — ${variant.name || family.name}`); title.href = (variant.awpwUrl || family.url + '#model-' + item.sku);
        row.append(title, element('p', variant.label + (variant.material ? ' · ' + variant.material : '')));
        const fields = element('div', undefined, 'aw-rfq-item-fields');
        const qtyLabel = element('label', 'Requested quantity');
        const quantity = element('input'); quantity.type = 'number'; quantity.min = '1'; quantity.max = '1000000000'; quantity.step = '1'; quantity.value = item.quantity ?? ''; quantity.placeholder = 'Enter quantity'; quantity.dataset.awQuantity = ''; quantity.setAttribute('aria-label', `Requested quantity for ${item.sku}`);
        savedValues.set(quantity, quantity.value);
        quantity.addEventListener('change', () => {
          const number = Number(quantity.value);
          if ((quantity.validity && quantity.validity.badInput) || (quantity.value && (!Number.isSafeInteger(number) || number < 1 || number > 1000000000))) { quantity.setCustomValidity('Enter a whole number between 1 and 1,000,000,000.'); quantity.reportValidity(); return; }
          quantity.setCustomValidity(''); changeItems(items => items.map(row => row.sku === item.sku ? { ...row, quantity: quantity.value ? number : null } : row)); savedValues.set(quantity, quantity.value); localStatus(storageNotice());
        });
        quantity.addEventListener('input', () => { quantity.setCustomValidity(''); const number = Number(quantity.value); changeItems(items => items.map(row => row.sku === item.sku ? { ...row, quantity: quantity.value && Number.isSafeInteger(number) && number > 0 && number <= 1000000000 ? number : null } : row)); savedValues.set(quantity, quantity.value); if (!storageAvailable) localStatus(storageNotice()); });
        qtyLabel.append(quantity);
        const unitLabel = element('label', 'Order unit'); const select = element('select'); select.dataset.awUnit = ''; select.setAttribute('aria-label', `Order unit for ${item.sku}`);
        const placeholder = element('option', 'Confirm unit'); placeholder.value = ''; select.append(placeholder);
        units.forEach(unit => { const option = element('option', unit); option.value = unit; select.append(option); }); select.value = item.unit;
        savedValues.set(select, select.value);
        select.addEventListener('change', () => { changeItems(items => items.map(row => row.sku === item.sku ? { ...row, unit: units.includes(select.value) ? select.value : '' } : row)); savedValues.set(select, select.value); localStatus(storageNotice()); }); unitLabel.append(select);
        const remove = element('button', 'Remove'); remove.type = 'button'; remove.dataset.awRemove = ''; remove.setAttribute('aria-label', `Remove ${item.sku} from RFQ`);
        remove.addEventListener('click', () => {
          let index = 0;
          let removedItem = false;
          changeItems(items => {
            index = Math.max(0, items.findIndex(row => row.sku === item.sku));
            const removed = items.find(row => row.sku === item.sku);
            if (removed) { clearedItems = [{ ...removed }]; undoRemovedSku = item.sku; removedItem = true; }
            return items.filter(row => row.sku !== item.sku);
          });
          renderRfq(false);
          const rows = section.querySelectorAll('[data-aw-rfq-sku]');
          const next = rows[Math.min(index, rows.length - 1)];
          (next ? next.querySelector('[data-aw-remove]') : section.querySelector('[data-aw-brief]')).focus();
          localStatus(`${removedItem ? `Removed ${item.sku}. Undo remove restores its requested quantity and unit.` : `${item.sku} is no longer in the RFQ list.`} ${storageNotice()}`);
        });
        fields.append(qtyLabel, unitLabel, remove); row.append(fields); container.append(row);
      });
      const brief = section.querySelector('[data-aw-brief]'); if (brief.value !== memoryBrief) brief.value = memoryBrief;
      savedValues.set(brief, brief.value);
      if (restoreFocus && focusedField) {
        const row = [...section.querySelectorAll('[data-aw-rfq-sku]')].find(row => row.dataset.awRfqSku === focusedSku);
        const field = row && [...row.querySelectorAll('input, select, button')].find(field => Object.hasOwn(field.dataset, focusedField));
        (field || brief).focus({ preventScroll: true });
      }
    });
    updateListState();
    updatePreview();
  }
  function buildBrief() {
    const lines = ['ANWELLUP — RFQ DRAFT', 'Local draft only. No enquiry has been sent.', 'Created: ' + new Date().toISOString(), '', 'MODEL SHORTLIST'];
    if (!memoryItems.length) lines.push('No models selected.');
    memoryItems.forEach(item => {
      const { family, variant } = models.get(item.sku);
      lines.push('', item.sku + ' — ' + (variant.name || family.name), 'Format / trade size: ' + variant.label, 'Material: ' + (variant.material || (family.materials.length === 1 ? family.materials[0] : 'Confirm by model')), 'Listed dimensions: ' + (variant.dimensions || 'Not provided'), 'Weight / basis weight / thickness: ' + (variant.weight || 'Not provided'), 'Listed packing: ' + (variant.pack || 'Not provided'), 'Requested quantity: ' + (item.quantity ?? 'TO CONFIRM') + ' ' + (item.unit || '(ORDER UNIT TO CONFIRM)'), 'Reference: ' + (variant.awpwUrl || family.url + '#model-' + item.sku));
    });
    lines.push('', 'ORDER BRIEF', memoryBrief || 'Destination, use, components, packing, artwork, documents and timing to confirm.', '', data.specificationNotice, '', 'Business contact: ' + data.contact.email + ' | WhatsApp ' + data.contact.whatsappDisplay);
    return lines.join('\n');
  }
  function legacySnapshot() {
    try { return { raw: localStorage.getItem(legacyKey) || '', marker: localStorage.getItem(legacyMarkerKey) || '' }; }
    catch { return { raw: '', marker: '', unavailable: true }; }
  }
  function legacyFingerprint(raw) {
    // A non-security content identifier; the marker contains no private draft text.
    let a = 2166136261, b = 5381;
    for (let i = 0; i < raw.length; i++) { a = Math.imul(a ^ raw.charCodeAt(i), 16777619); b = Math.imul(b, 33) ^ raw.charCodeAt(i); }
    return raw.length + ':' + (a >>> 0).toString(16) + ':' + (b >>> 0).toString(16);
  }
  function inspectLegacy(raw) {
    const result = { products: [], equipment: [], unresolved: 0, invalid: false };
    let rows;
    try { rows = JSON.parse(raw); } catch { result.invalid = true; return result; }
    if (!Array.isArray(rows) || rows.length > 5000) { result.invalid = true; return result; }
    const seen = new Set();
    rows.forEach(row => {
      if (!row || typeof row !== 'object' || typeof row.sku !== 'string' || typeof row.name !== 'string' || typeof row.category !== 'string') { result.unresolved++; return; }
      if (seen.has(row.sku)) return;
      seen.add(row.sku);
      if (models.has(row.sku)) result.products.push(row.sku);
      else if (Object.hasOwn(equipmentNames, row.sku)) result.equipment.push(row.sku);
      else result.unresolved++;
    });
    return result;
  }
  function refreshLegacy(section) {
    const panel = section.querySelector('[data-aw-legacy-recovery]');
    if (!panel) return;
    const snapshot = legacySnapshot();
    const hasRaw = Boolean(snapshot.raw && snapshot.raw !== '[]');
    panel.hidden = !hasRaw && !snapshot.unavailable;
    section.querySelector('[data-aw-legacy-preview]').value = snapshot.raw;
    const status = section.querySelector('[data-aw-legacy-status]');
    const button = section.querySelector('[data-aw-legacy-import]');
    const parsed = inspectLegacy(snapshot.raw);
    const recovered = hasRaw && snapshot.marker === legacyFingerprint(snapshot.raw);
    button.disabled = !hasRaw || parsed.invalid || !parsed.products.length && !parsed.equipment.length;
    button.textContent = recovered ? 'Add earlier selection again' : 'Add earlier selection to this draft';
    status.textContent = snapshot.unavailable ? 'Browser storage is unavailable. An earlier saved selection cannot be read here. Keep this page open and copy or download your current draft.'
      : parsed.invalid && hasRaw ? 'This earlier selection could not be read as a valid list. The original has not been changed. Copy or download it for manual review.'
      : !hasRaw ? 'No earlier saved selection was found.'
      : `${parsed.products.length} catalogue model(s), ${parsed.equipment.length} equipment reference(s). ${parsed.unresolved ? `${parsed.unresolved} unrecognised or incomplete entry/entries will remain in the original only. Copy or download the original to include them manually. ` : ''}${recovered ? 'This saved selection was recovered before. Nothing is added again automatically; you can choose to add it again.' : 'Nothing has been added yet.'}`;
  }
  function recoverLegacy(section) {
    // Capture readable cross-tab state before syncVisibleDraft attempts a write.
    // A quota failure switches later reads to page memory; that fallback must hold
    // the newest untouched brief, while syncVisibleDraft still applies real edits.
    memoryItems = latestItems();
    memoryBrief = latestBrief();
    if (!syncVisibleDraft(section)) return;
    const status = section.querySelector('[data-aw-legacy-status]');
    const snapshot = legacySnapshot();
    const parsed = inspectLegacy(snapshot.raw);
    if (snapshot.unavailable || !snapshot.raw || parsed.invalid || !parsed.products.length && !parsed.equipment.length) { refreshLegacy(section); return; }
    // Re-read the latest WP draft immediately before merging; never replace a newer
    // tab's quantities, units, products or written brief with the historical shape.
    const currentItems = latestItems();
    const currentBrief = latestBrief();
    if (storageAvailable && read(briefKey, '').length > 12000) { status.textContent = 'Your saved written brief exceeds this editor\'s limit. Nothing from the earlier selection was added. The saved brief and original selection were kept; copy or download the original for manual review.'; return; }
    const existing = new Set(currentItems.map(item => item.sku));
    const nextItems = [...currentItems, ...parsed.products.filter(sku => !existing.has(sku)).map(sku => ({ sku, quantity: null, unit: '' }))];
    const extra = parsed.equipment.filter(sku => !currentBrief.includes(sku)).map(sku => `Equipment enquiry: ${sku} — ${equipmentNames[sku]}\nTarget container / output / destination: to confirm.`).join('\n\n');
    const nextBrief = currentBrief + (currentBrief.trim() && extra ? '\n\n' : '') + extra;
    if (nextBrief.length > 12000) { status.textContent = 'Your written brief has no room for these equipment references. Nothing from the earlier selection was added. Your existing draft and original selection were kept. Copy or download the original and add the references manually.'; return; }
    memoryItems = nextItems; memoryBrief = nextBrief;
    let persisted = false;
    if (storageAvailable) {
      const itemsSaved = write(itemKey, JSON.stringify(nextItems));
      const briefSaved = itemsSaved && write(briefKey, nextBrief);
      try {
        persisted = Boolean(itemsSaved && briefSaved && localStorage.getItem(itemKey) === JSON.stringify(nextItems) && localStorage.getItem(briefKey) === nextBrief);
        if (persisted) persisted = write(legacyMarkerKey, legacyFingerprint(snapshot.raw)) && localStorage.getItem(legacyMarkerKey) === legacyFingerprint(snapshot.raw);
      } catch { persisted = false; }
    }
    if (!persisted) storageAvailable = false;
    renderRfq(); refreshLegacy(section);
    status.textContent = persisted
      ? `Earlier catalogue models and equipment references were added to this draft; existing quantities and units were kept. ${parsed.unresolved ? 'Some entries remain only in the original: copy or download it for manual review. ' : ''}Your original selection is unchanged. No enquiry has been sent.`
      : 'Recovery could not be saved reliably. The combined draft is held only on this page; keep it open and copy or download it now. The original earlier selection is unchanged. No enquiry has been sent.';
    localStatus(persisted ? storageNotice() : 'Keep this page open and download the combined draft. Browser storage could not save the recovery. No enquiry has been sent.');
  }
  document.querySelectorAll('[data-aw-rfq]').forEach(section => {
    const panel = section.querySelector('[data-aw-legacy-recovery]');
    if (!panel) return;
    section.querySelector('[data-aw-legacy-import]').addEventListener('click', () => recoverLegacy(section));
    section.querySelector('[data-aw-legacy-copy]').addEventListener('click', async () => {
      const preview = section.querySelector('[data-aw-legacy-preview]');
      const status = section.querySelector('[data-aw-legacy-status]');
      try { await navigator.clipboard.writeText(preview.value); status.textContent = 'Original earlier selection copied. Review it before sharing. No enquiry has been sent.'; }
      catch { panel.open = true; preview.focus(); preview.select(); status.textContent = 'Copy was unavailable. Select and copy the original text above manually.'; }
    });
    section.querySelector('[data-aw-legacy-download]').addEventListener('click', () => {
      const preview = section.querySelector('[data-aw-legacy-preview]');
      const status = section.querySelector('[data-aw-legacy-status]');
      try { const url = URL.createObjectURL(new Blob([preview.value], { type: 'text/plain;charset=utf-8' })); const link = element('a'); link.href = url; link.download = 'ANWELLUP-earlier-RFQ-selection.txt'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); status.textContent = 'Original selection download prepared. Check your browser downloads; no enquiry has been sent.'; }
      catch { panel.open = true; preview.focus(); preview.select(); status.textContent = 'Download was unavailable. Select and copy the original text above manually.'; }
    });
    refreshLegacy(section);
  });
  document.querySelectorAll('[data-aw-add]').forEach(button => button.addEventListener('click', () => {
    const sku = button.dataset.awAdd; if (!models.has(sku)) return;
    changeItems(items => items.some(item => item.sku === sku) ? items : [...items, { sku, quantity: null, unit: '' }]);
    renderRfq(); localStatus(`${sku} is in your RFQ list. ${storageNotice()}`);
  }));
  document.querySelectorAll('[data-aw-rfq]').forEach(section => {
    const brief = section.querySelector('[data-aw-brief]');
    brief.addEventListener('input', () => { saveBrief(brief.value); savedValues.set(brief, brief.value); });
    section.querySelector('[data-aw-save]').addEventListener('click', () => { if (syncVisibleDraft(section)) localStatus(storageNotice()); });
    section.querySelectorAll('[data-aw-contact-fallback]').forEach(link => { link.hidden = true; });
    section.querySelectorAll('[data-aw-open-email], [data-aw-open-whatsapp]').forEach(button => {
      button.hidden = false;
      button.addEventListener('click', () => {
        if (!syncVisibleDraft(section)) return;
        const links = updateContactGuidance(section, buildBrief());
        const channel = Object.hasOwn(button.dataset, 'awOpenEmail') ? 'email' : 'whatsapp';
        localStatus(links[channel].needsCopy
          ? 'Copy or download your full brief and add it in the app before sending. Opening a contact app does not send an enquiry.'
          : 'Review the prepared message in your contact app. You choose when to send it.');
        // Keep private RFQ text out of DOM hrefs and automatic outbound-link
        // tracking. The URL exists only here, after an explicit user action.
        openContactDraft(channel, links[channel].href);
      });
    });
    const clear = section.querySelector('[data-aw-clear]');
    const undo = element('button', 'Undo clear', 'aw-rfq-undo'); undo.type = 'button'; undo.dataset.awUndo = ''; undo.hidden = true; clear.after(undo);
    clear.addEventListener('click', () => {
      let changed = false;
      changeItems(items => { if (items.length) { clearedItems = items.map(item => ({ ...item })); undoRemovedSku = null; changed = true; } return []; });
      renderRfq(); localStatus(`${changed ? 'Selected models cleared. Undo clear restores this selection.' : 'Your RFQ list is already empty.'} Your written brief is retained. ${storageNotice()}`);
    });
    undo.addEventListener('click', () => {
      const restoredSku = undoRemovedSku;
      changeItems(items => { const existing = new Set(items.map(item => item.sku)); return [...items, ...clearedItems.filter(item => !existing.has(item.sku))]; });
      clearedItems = []; undoRemovedSku = null; renderRfq();
      const restoredRow = restoredSku && [...section.querySelectorAll('[data-aw-rfq-sku]')].find(row => row.dataset.awRfqSku === restoredSku);
      (restoredRow ? restoredRow.querySelector('[data-aw-remove]') : clear).focus(); localStatus(`Selection restored. ${storageNotice()}`);
    });
    section.querySelector('[data-aw-download]').addEventListener('click', () => {
      if (!syncVisibleDraft(section)) return;
      const url = URL.createObjectURL(new Blob([buildBrief()], { type: 'text/plain;charset=utf-8' })); const anchor = element('a'); anchor.href = url; anchor.download = 'ANWELLUP-RFQ-draft-' + new Date().toISOString().slice(0, 10) + '.txt'; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      section.querySelector('[data-aw-preview-panel]').open = true;
      localStatus('Download prepared. If your browser did not save the file, use the RFQ text preview or Copy brief. Unspecified quantities and units are marked TO CONFIRM. No enquiry has been sent.');
    });
    section.querySelector('[data-aw-copy]').addEventListener('click', async () => {
      if (!syncVisibleDraft(section)) return;
      section.querySelector('[data-aw-preview-panel]').open = true; const preview = section.querySelector('[data-aw-preview]');
      try { if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('Clipboard unavailable'); await navigator.clipboard.writeText(preview.value); localStatus('Brief copied. No enquiry has been sent.'); }
      catch { preview.focus(); preview.select(); localStatus('The brief is selected in the text preview. Copy it manually; no enquiry has been sent.'); }
    });
  });
  document.querySelectorAll('[data-aw-catalog]').forEach(section => {
    const form = section.querySelector('form'); const query = section.querySelector('[data-aw-search]'); const category = section.querySelector('[data-aw-category]'); const material = section.querySelector('[data-aw-material]');
    const ranges = data.productRanges || []; const rangeApi = window.AWProductRanges;
    if (!rangeApi) return;
    let composing = false;
    const scope = section.dataset.categoryScope || 'all'; const rangeScope = section.dataset.rangeScope || 'all';
    const initial = rangeApi.readFilters(location.search, ranges, data.categories);
    const initialCategory = scope !== 'all' ? scope : rangeScope === 'all' ? initial.category : 'all';
    if (initialCategory !== 'all' && ![...category.options].some(option => option.value === 'legacy:' + initialCategory)) {
      const old = data.categories.find(item => item.id === initialCategory); const option = element('option', old.label + ' (collection)'); option.value = 'legacy:' + initialCategory; category.append(option);
    }
    query.value = initial.query;
    category.value = initialCategory !== 'all' ? 'legacy:' + initialCategory : rangeScope !== 'all' ? rangeScope : initial.range;
    function selectedCategory() { return category.value.startsWith('legacy:') ? category.value.slice(7) : 'all'; }
    function selectedRange() { return ranges.find(range => range.id === category.value) || null; }
    function scopedFamilies() { return rangeApi.rangeFamilies(data.families, selectedRange(), data.assets); }
    function options(value = 'all') { material.replaceChildren(); const all = element('option', 'All materials'); all.value = 'all'; material.append(all); search.materialsForCategory(scopedFamilies(), selectedCategory()).forEach(name => { const option = element('option', name); option.value = name; material.append(option); }); material.value = [...material.options].some(option => option.value === value) ? value : 'all'; }
    options(initial.material);
    function update(writeUrl = true) {
      const families = search.filterCatalog(scopedFamilies(), selectedCategory(), query.value, material.value); const visible = new Set(families.map(f => f.id));
      section.querySelectorAll('[data-aw-family-card]').forEach(card => {
        card.hidden = !visible.has(card.dataset.awFamilyCard); const results = card.querySelector('[data-aw-matches]'); results.replaceChildren();
        if (!card.hidden) {
          const family = families.find(item => item.id === card.dataset.awFamilyCard);
          const count = card.querySelector('[data-aw-family-count]'); if (count) count.textContent = family.sku + ' · ' + family.variants.length + ' model reference' + (family.variants.length === 1 ? '' : 's');
          const name = card.querySelector('[data-aw-family-name]'); if (name) name.textContent = family.name;
          const summary = card.querySelector('[data-aw-family-summary]'); if (summary) summary.textContent = family.summary;
          const materials = card.querySelector('[data-aw-family-materials]'); if (materials) materials.textContent = family.materials.join(' · ');
          const image = card.querySelector('img'); if (image) { image.src = family.imageUrl; image.alt = family.name; }
          if (query.value.trim()) {
            const matches = search.matchingVariants(family.variants, query.value, family, material.value);
            if (matches.length) { results.append(element('p', matches.length + ' matching model reference' + (matches.length === 1 ? '' : 's'))); matches.forEach(variant => { const link = element('a', variant.sku + ' · ' + variant.label, 'aw-catalog-model-match'); link.href = (variant.awpwUrl || family.url + '#model-' + variant.sku); results.append(link); }); }
          }
        }
      });
      const count = section.querySelector('[data-aw-result-count]'); count.textContent = families.length + ' product ' + (families.length === 1 ? 'family' : 'families') + ' found' + (families.length ? '.' : '. Try an exact AW SKU or a broader format, or reset the filters.'); count.classList.toggle('aw-catalog-empty', !families.length);
      if (writeUrl) {
        try {
          const target = location.pathname + rangeApi.writeFilters(location.search, { range: selectedRange()?.id || 'all', category: selectedCategory(), query: query.value, material: material.value }) + location.hash;
          if (target !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', target);
        } catch {} // A restricted History API must not interrupt local filtering.
      }
    }
    // Typing, paste, deletion and IME composition keep results immediate without
    // emitting intermediate URLs to history-driven analytics or share links.
    form.addEventListener('submit', event => { event.preventDefault(); if (!composing) update(); });
    query.addEventListener('input', () => update(false));
    query.addEventListener('compositionstart', () => { composing = true; });
    query.addEventListener('compositionend', () => { composing = false; update(false); });
    category.addEventListener('change', () => { options(); update(); }); material.addEventListener('change', () => update());
    section.querySelector('[data-aw-reset]').addEventListener('click', () => { query.value = ''; category.value = scope !== 'all' ? 'legacy:' + scope : rangeScope; options(); update(); }); update(false);
  });
  window.addEventListener('storage', event => {
    if (event.key === legacyKey || event.key === legacyMarkerKey || event.key === null) document.querySelectorAll('[data-aw-rfq]').forEach(refreshLegacy);
    if (!storageAvailable || (event.key !== null && event.key !== itemKey && event.key !== briefKey)) return;
    if (event.storageArea && event.storageArea !== localStorage) return;
    if (event.key === null || event.key === itemKey) memoryItems = latestItems();
    if (event.key === null || event.key === briefKey) memoryBrief = latestBrief();
    renderRfq(); localStatus(storageAvailable ? 'Draft updated from another browser tab. No enquiry has been sent.' : storageNotice());
  });
  renderRfq(); if (!storageAvailable) localStatus(storageNotice());
})();
