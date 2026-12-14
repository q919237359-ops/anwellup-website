(function () {
  'use strict';

  // Continue the public Next.js site's direct GA4 and Clarity configuration.
  // Source: /_next/static/chunks/3lkmp3315t7tb.js (public build, not credentials).
  // Preview/local hosts create no queues, listeners, or analytics requests.
  if (!/^(www\.)?anwellup\.com$/.test(window.location.hostname)) return;
  if (window.__anwellupStaticAnalytics) return;

  var ga4Id = 'G-M59JFV53QJ';
  var clarityId = 'yeusnemjlt';
  window.dataLayer = window.dataLayer || [];
  if (typeof window.dataLayer.push !== 'function') return;
  window.__anwellupStaticAnalytics = true;

  // Same URL policy as Next's src/lib/analytics-context.ts. Keep unknown query
  // keys, search terms, URL credentials and fragments out of analytics context.
  var sources = new Set(['google', 'bing', 'yahoo', 'duckduckgo', 'baidu', 'facebook', 'instagram', 'linkedin', 'youtube', 'tiktok', 'pinterest', 'x', 'twitter', 'newsletter', 'email', 'whatsapp', 'chatgpt', 'perplexity', 'copilot']);
  var media = new Set(['organic', 'cpc', 'ppc', 'paid_search', 'paid_social', 'social', 'email', 'referral', 'display', 'affiliate', 'video', 'sms', 'qr', 'offline']);
  function analyticsURL(value, marketing) {
    if (!value) return '';
    try {
      var url = new URL(value, window.location.origin);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
      var retained = new URLSearchParams();
      if (marketing) url.searchParams.forEach(function (raw, key) {
        var name = key.toLowerCase(); var normalized = raw.toLowerCase();
        if ((name === 'utm_source' && sources.has(normalized)) || (name === 'utm_medium' && media.has(normalized))) retained.set(name, normalized);
        else if (['gclid', 'dclid', 'gbraid', 'wbraid', 'fbclid'].includes(name) && /^[A-Za-z0-9_-]{10,256}$/.test(raw)) retained.set(name, raw);
        else if (name === 'msclkid' && /^[a-fA-F0-9]{32}$/.test(raw)) retained.set(name, raw);
      });
      url.username = ''; url.password = ''; url.hash = ''; url.search = retained.toString();
      return url.href;
    } catch (error) { return ''; }
  }
  function parameters(value) {
    var clean = Object.assign({}, value || {});
    Object.keys(clean).forEach(function (key) { if (/^(q|s|search|query|keyword|search_term)$/i.test(key)) delete clean[key]; });
    clean.page_location = analyticsURL(typeof clean.page_location === 'string' ? clean.page_location : window.location.href, true);
    clean.page_referrer = analyticsURL(typeof clean.page_referrer === 'string' ? clean.page_referrer : document.referrer, false);
    return clean;
  }
  // Preserve early interaction commands and the Arguments shape required by gtag.
  Array.prototype.forEach.call(window.dataLayer, function (entry) {
    if (entry && (entry[0] === 'event' || entry[0] === 'config')) { entry[2] = parameters(entry[2]); if (entry.length < 3) entry.length = 3; }
    else if (entry && entry[0] === 'set' && typeof entry[1] === 'object') entry[1] = parameters(entry[1]);
  });
  var dispatch = window.gtag || function () { window.dataLayer.push(arguments); };
  window.gtag = function () {
    if (arguments[0] === 'event' || arguments[0] === 'config') arguments[2] = parameters(arguments[2]);
    else if (arguments[0] === 'set' && typeof arguments[1] === 'object') arguments[1] = parameters(arguments[1]);
    // Extending arguments[2] does not increase arguments.length for two-argument config.
    var args = Array.prototype.slice.call(arguments);
    if (arguments[0] === 'event' || arguments[0] === 'config') args[2] = arguments[2];
    try { dispatch.apply(window, args); } catch (error) { /* Analytics cannot block a contact action. */ }
  };

  function queued(command, id) {
    return Array.prototype.some.call(window.dataLayer, function (entry) {
      return entry && entry[0] === command && (id === undefined || entry[1] === id);
    });
  }

  function load(id, source) {
    if (document.getElementById(id)) return;
    var wanted = new URL(source);
    var exists = Array.prototype.some.call(document.getElementsByTagName('script'), function (script) {
      if (!script.src) return false;
      try {
        var current = new URL(script.src, window.location.href);
        return current.origin === wanted.origin && current.pathname === wanted.pathname &&
          current.searchParams.get('id') === wanted.searchParams.get('id');
      } catch (error) { return false; }
    });
    if (exists) return;
    var script = document.createElement('script');
    script.id = id;
    script.async = true;
    script.src = source;
    (document.head || document.body).appendChild(script);
  }

  // config sends the normal page_view; do not send a second explicit page_view.
  // Initialize before inserting the async loader, including on very fast loads.
  window.gtag('set', parameters());
  if (!queued('config', ga4Id)) {
    if (!queued('js')) window.gtag('js', new Date());
    window.gtag('config', ga4Id, parameters());
  }
  load('anwellup-ga4-loader', 'https://www.googletagmanager.com/gtag/js?id=' + ga4Id);

  window.clarity = window.clarity || function () {
    (window.clarity.q = window.clarity.q || []).push(arguments);
  };
  load('anwellup-clarity-loader', 'https://www.clarity.ms/tag/' + clarityId);

  document.addEventListener('click', function (event) {
    if (event.defaultPrevented) return;
    var link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!link) return;
    var href = link.getAttribute('href') || '';
    var name = '';
    if (/^mailto:/i.test(href)) name = 'email_click';
    else {
      try {
        var destination = new URL(href, window.location.href);
        if (destination.protocol === 'https:' && destination.hostname === 'wa.me') name = 'whatsapp_click';
      } catch (error) { return; }
    }
    // Do not send destinations, query strings, message text, or form/RFQ values.
    // Saving/downloading a local draft is not a generate_lead conversion.
    if (name) window.gtag('event', name, { location: window.location.pathname });
  });
})();
