/* jbt-track.js — one tracker for every client site. v1, 2026-11-28.
   Load AFTER the gtag loader + config lines. Configure with window.JBT before this file:
     window.JBT = { phones: { '5597399519': 'main', '5596488508': 'roofing' },   // digits -> label
                    thanks: ['/thanks', '/thank-you'],                              // thank-you page paths (prefix match)
                    adsLeadSendTo: 'AW-XXXXXXXXXX/LABEL',                           // Google Ads form conversion, or ''
                    adsCallSendTo: '' };                                            // Google Ads website-call conversion, or ''
   What it does:
     click_to_call {phone_line}, email_click, form_start (once per page)
     saves utm_*, gclid, other click ids, landing page and referrer for the session and writes them into
       hidden inputs of the same names on any POST form (inputs must exist in the form AND in the Netlify stub)
     generate_lead + the Ads conversion ONLY on a thank-you page reached after a real submit in this session
   Never sends a name, phone number, email or message text to Google. */
(function () {
  'use strict';
  var C = window.JBT || {}, PH = C.phones || {}, TH = C.thanks || ['/thanks', '/thank-you'];
  var FIELDS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'click_id', 'landing_page', 'referrer'];
  window.dataLayer = window.dataLayer || [];
  var gt = window.gtag || function () { window.dataLayer.push(arguments); };
  var SS = null; try { SS = window.sessionStorage; SS.setItem('jbt_t', '1'); SS.removeItem('jbt_t'); } catch (e) { SS = null; }
  var A = {}; try { A = JSON.parse((SS && SS.getItem('jbt_attr')) || '{}') || {}; } catch (e) { A = {}; }
  if (!A.landing_page) {
    var q; try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
    var g = function (k) { var v = q ? q.get(k) : null; return v ? String(v).slice(0, 200) : ''; };
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid'].forEach(function (k) { var v = g(k); if (v) A[k] = v; });
    var c = []; ['gbraid', 'wbraid', 'msclkid', 'fbclid'].forEach(function (k) { var v = g(k); if (v) c.push(k + ':' + v); });
    if (c.length) A.click_id = c.join('|').slice(0, 300);
    A.landing_page = location.host + location.pathname; A.referrer = (document.referrer || '').slice(0, 200);
    try { if (SS) SS.setItem('jbt_attr', JSON.stringify(A)); } catch (e) { }
  }
  window.jbtAttr = A;
  var ev = window.jbtEvent = function (name, extra) { try { gt('event', name, Object.assign({}, extra || {})); } catch (e) { } };

  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[href^="tel:"],a[href^="mailto:"]') : null; if (!a) return;
    var h = a.getAttribute('href') || '';
    if (h.indexOf('tel:') === 0) {
      var d = h.replace(/\D/g, '').slice(-10);
      ev('click_to_call', { phone_line: PH[d] || 'other', page_path: location.pathname });
      if (C.adsCallSendTo) ev('conversion', { send_to: C.adsCallSendTo });
    } else ev('email_click', { page_path: location.pathname });
  });
  var isLeadForm = function (f) { return f && f.tagName === 'FORM' && (f.getAttribute('method') || '').toLowerCase() === 'post'; };
  var started = false;
  document.addEventListener('focusin', function (e) {
    var f = e.target.closest ? e.target.closest('form') : null;
    if (isLeadForm(f) && !started) { started = true; ev('form_start', { form: f.getAttribute('name') || '', page_path: location.pathname }); }
  });
  document.addEventListener('submit', function (e) {
    var f = e.target; if (!isLeadForm(f)) return;
    try { FIELDS.forEach(function (k) { if (f.elements[k]) f.elements[k].value = A[k] || ''; }); } catch (err) { }
    var val = function (n) { return f.elements[n] ? String(f.elements[n].value).slice(0, 60) : ''; };
    try { if (SS) SS.setItem('jbt_lead', JSON.stringify({ t: Date.now(), form: f.getAttribute('name') || '', service: val('service') || val('roof-type'), city: val('city') || val('property-city'), page: location.pathname })); } catch (err) { }
  }, true);

  if (TH.some(function (p) { return location.pathname.indexOf(p) === 0; })) {
    var L = null, ok = false;
    try { L = JSON.parse(sessionStorage.getItem('jbt_lead') || 'null'); sessionStorage.removeItem('jbt_lead'); ok = !!L && (Date.now() - L.t < 18e5); }
    catch (e) { var n = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {}; ok = document.referrer.indexOf(location.host) > -1 && n.type !== 'reload'; }
    if (ok) {
      ev('generate_lead', { form: (L && L.form) || '', service: (L && L.service) || '', lead_city: (L && L.city) || '', lead_page: (L && L.page) || '', lead_source: A.utm_source || (A.gclid ? 'google_ads' : ''), lead_campaign: A.utm_campaign || '' });
      if (C.adsLeadSendTo) ev('conversion', { send_to: C.adsLeadSendTo });
    }
  }
})();
