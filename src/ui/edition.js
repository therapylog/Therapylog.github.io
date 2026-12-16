/* The store edition, applied to the running app (src/logic/edition.js says
 * what it is).
 *
 * The new screens ask tlIsStore() and draw the store version themselves.
 * This file covers the rest:
 *
 *   tlElsewhereScreen   what a web-only route shows in the store edition:
 *                       where the material is, and a link to the public page.
 *   tlEditionInstall    run once at start-up (tlShellInit). In the store
 *                       edition it fences off the old app's pages and tabs
 *                       that are left out, whatever old code calls them;
 *                       removes TherapyLog's own optimal bands from the lab
 *                       ranges; and trims the old log page's medication list.
 *                       On the web it only reads ?edition=, for previewing.
 */

function tlElsewhereScreen(el, name) {
  var r = (typeof TL_ROUTES !== 'undefined' && TL_ROUTES[name]) || {};
  var href = TL_ROUTE_ELSEWHERE[name];
  /* A bare route draws no top bar, so the card brings its own way back. */
  var back = r.bare ? '<div class="ds-header tl-top-row"><button type="button" class="ds-btn ds-btn-ghost tl-back" data-tl-back>' +
    tlIcon('caret-left') + '<span>Back</span></button></div>' : '';
  el.innerHTML = '<div class="ds-screen tl-elsewhere ds-under-tabbar">' + back +
    '<div class="ds-card tl-empty">' + tlHex('export', { size: 'lg' }) +
    '<p class="tl-empty-t">' + tlEsc(r.title || 'This') + ' is on therapylog.app</p>' +
    '<p class="ds-small ds-muted">This app keeps your record: doses, labs, readings and photos. ' +
      (href ? 'The page opens in your browser.' : 'This part of TherapyLog is on the web.') + '</p>' +
    (href ? '<a class="ds-btn ds-btn-primary ds-btn-block" href="' + tlEsc(href) + '" target="_blank" rel="noopener">Open on therapylog.app</a>' : '') +
    '</div></div>';
}

/* The public page for a compound, when the site has one. */
function tlPublicCompoundHref(id) {
  var slug = (typeof TL_PUBLIC_COMPOUNDS !== 'undefined' && TL_PUBLIC_COMPOUNDS) ? TL_PUBLIC_COMPOUNDS[id] : null;
  return slug ? '/compounds/' + slug + '/' : '/compounds/';
}

/* Wrap one of the old app's global functions so the store edition refuses
   some of its calls. `refuse(args)` says whether to; a refused call goes to
   Today instead. */
function tlEditionFence(fnName, refuse) {
  var original = window[fnName];
  if (typeof original !== 'function' || original.tlFenced) return;
  var fenced = function () {
    if (refuse(arguments)) {
      if (typeof tlGo === 'function') tlGo('today', true);
      return undefined;
    }
    return original.apply(this, arguments);
  };
  fenced.tlFenced = true;
  /* The shell's own wrapper (tlWrapLegacy) checks this. */
  if (original.tlWrapped) fenced.tlWrapped = true;
  window[fnName] = fenced;
}

function tlEditionInstall() {
  try {
    var m = /[?&]edition=(store|web)\b/.exec(location.search || '');
    if (m) { if (m[1] === 'store') sessionStorage.setItem('tl-edition', 'store'); else sessionStorage.removeItem('tl-edition'); }
  } catch (e) {}
  if (!tlIsStore()) return;
  document.body.classList.add('tl-store');

  tlEditionFence('showPage', function (a) { return TL_STORE_PAGES_OUT.indexOf(a[0]) >= 0; });
  tlEditionFence('showToolTab', function (a) { return TL_STORE_TOOL_TABS_OUT.indexOf(a[1]) >= 0; });
  tlEditionFence('showCycleTab', function (a) { return TL_STORE_CYCLE_TABS_OUT.indexOf(a[1]) >= 0; });

  /* Optimal bands: gone from the static table, from the registry built out of
     it, and from the age- and sex-adjusted ranges, which every flag, report
     and range line reads. */
  if (typeof LAB_REF !== 'undefined' && LAB_REF) {
    Object.keys(LAB_REF).forEach(function (k) { LAB_REF[k] = tlWithoutOptimal(LAB_REF[k]); });
  }
  if (typeof MARKER_REGISTRY !== 'undefined' && MARKER_REGISTRY) {
    Object.keys(MARKER_REGISTRY).forEach(function (k) { if (MARKER_REGISTRY[k]) delete MARKER_REGISTRY[k].optimal; });
  }
  if (typeof getAdjustedLabRanges === 'function' && !getAdjustedLabRanges.tlFenced) {
    var adjusted = getAdjustedLabRanges;
    window.getAdjustedLabRanges = function () {
      var r = adjusted.apply(this, arguments), out = {};
      if (!r || typeof r !== 'object') return r;
      Object.keys(r).forEach(function (k) { out[k] = tlWithoutOptimal(r[k]); });
      return out;
    };
    window.getAdjustedLabRanges.tlFenced = true;
  }

  /* The old log page's list: no anabolic steroid or SARM groups. */
  var sel = document.getElementById('mmed');
  if (sel) {
    Array.prototype.slice.call(sel.querySelectorAll('optgroup')).forEach(function (g) {
      if (TL_STORE_LOG_GROUPS_OUT.indexOf(g.getAttribute('label')) >= 0) g.parentNode.removeChild(g);
    });
  }
}
