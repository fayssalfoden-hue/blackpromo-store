/* Search results: broad match first, then narrow with the sidebar.
 *
 * The search itself never filters by category — that is the whole point of
 * the requirement. Category, price and size are applied afterwards, in the
 * browser, over the result set the customer can already see.
 */
(function () {
  'use strict';

  // Sidebar categories, expressed against the real product fields.
  var CATS = [
    { label: 'رجالي',  test: function (p) { return p.gender === 'men'; } },
    { label: 'نسائي',  test: function (p) { return p.gender === 'women'; } },
    { label: 'رياضي',  test: function (p) { return p.category === 'sport'; } },
    { label: 'كاجوال', test: function (p) { return p.category === 'casual'; } },
    { label: 'رسمي',   test: function (p) { return p.category === 'formal'; } }
  ];
  var SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

  var CAT_AR = { men: 'رجالي', women: 'نسائي', unisex: 'للجميع' };

  var all = [];             // everything the search returned
  var chosenCats = [];      // indexes into CATS
  var chosenSizes = [];
  var results, countEl, cardTpl, emptyEl;

  function param(n) {
    return new URLSearchParams(location.search).get(n) || '';
  }

  /* ---------------- sidebar construction from the page's own markup ---- */
  function buildCats() {
    var host = document.getElementById('bp-cats');
    if (!host) return;
    var tpl = host.querySelector('label');
    if (!tpl) return;
    host.innerHTML = '';
    CATS.forEach(function (c, i) {
      var row = tpl.cloneNode(true);
      var input = row.querySelector('input');
      var span = row.querySelector('span');
      if (input) { input.checked = false; input.setAttribute('data-cat', String(i)); }
      if (span) span.textContent = c.label;
      host.appendChild(row);
    });
    host.addEventListener('change', function () {
      chosenCats = [];
      host.querySelectorAll('input[data-cat]').forEach(function (i) {
        if (i.checked) chosenCats.push(Number(i.getAttribute('data-cat')));
      });
      render();
    });
  }

  function buildSizes() {
    var host = document.getElementById('bp-sizes-filter');
    if (!host) return;
    var btns = host.querySelectorAll('button');
    if (!btns.length) return;
    // The design ships one selected and one unselected button — reuse both
    // class strings verbatim rather than inventing a selected style.
    var offCls = btns[0].getAttribute('class');
    var offStyle = btns[0].getAttribute('style') || '';
    var onBtn = null;
    Array.prototype.forEach.call(btns, function (b) {
      if ((b.getAttribute('class') || '').indexOf('bg-primary') !== -1) onBtn = b;
    });
    var onCls = onBtn ? onBtn.getAttribute('class') : offCls;
    var onStyle = onBtn ? (onBtn.getAttribute('style') || '') : offStyle;

    host.innerHTML = '';
    SIZES.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = s;
      b.setAttribute('class', offCls);
      if (offStyle) b.setAttribute('style', offStyle); else b.removeAttribute('style');
      b.addEventListener('click', function () {
        var at = chosenSizes.indexOf(s);
        if (at === -1) chosenSizes.push(s); else chosenSizes.splice(at, 1);
        var on = chosenSizes.indexOf(s) !== -1;
        b.setAttribute('class', on ? onCls : offCls);
        if (on ? onStyle : offStyle) b.setAttribute('style', on ? onStyle : offStyle);
        else b.removeAttribute('style');
        render();
      });
      host.appendChild(b);
    });
  }

  /* ---------------- filtering ------------------------------------------ */
  function num(v) {
    var n = parseFloat(String(v || '').replace(/[^\d.]/g, ''));
    return isNaN(n) ? null : n;
  }

  function filtered() {
    var min = num(document.getElementById('bp-min') && document.getElementById('bp-min').value);
    var max = num(document.getElementById('bp-max') && document.getElementById('bp-max').value);
    var out = all.filter(function (p) {
      if (chosenCats.length) {
        var ok = chosenCats.some(function (i) { return CATS[i].test(p); });
        if (!ok) return false;
      }
      var price = BP.effectivePrice(p);
      if (min !== null && price < min) return false;
      if (max !== null && price > max) return false;
      if (chosenSizes.length) {
        var sizes = (p.sizes || []).map(function (s) { return String(s).toUpperCase(); });
        var hit = chosenSizes.some(function (s) { return sizes.indexOf(s) !== -1; });
        if (!hit) return false;
      }
      return true;
    });

    var sort = document.getElementById('bp-sort');
    var mode = sort ? sort.selectedIndex : 0;
    if (mode === 1) out.sort(function (a, b) { return BP.effectivePrice(a) - BP.effectivePrice(b); });
    if (mode === 2) out.sort(function (a, b) { return BP.effectivePrice(b) - BP.effectivePrice(a); });
    return out;
  }

  function render() {
    var list = filtered();
    results.innerHTML = '';
    list.forEach(function (p) {
      var node = BP.cardFrom(cardTpl, p);
      if (!node) return;
      var cat = node.querySelector('[data-bp="cat"]');
      if (cat) cat.textContent = CAT_AR[p.gender] || '';
      results.appendChild(node);
    });

    if (countEl) {
      countEl.textContent = list.length
        ? 'تم العثور على ' + list.length + ' منتج'
        : (all.length ? 'لا يوجد منتج يطابق الفلاتر المختارة'
                      : 'لا يوجد منتج يطابق هذا البحث');
    }
    if (emptyEl) emptyEl.classList.toggle('hidden', list.length > 0);
  }

  /* ---------------- boot ----------------------------------------------- */
  document.addEventListener('DOMContentLoaded', function () {
    BP.wireSearchBoxes();

    results = document.getElementById('bp-results');
    countEl = document.getElementById('bp-count');
    cardTpl = BP.cardTemplate(results);

    var term = param('q');
    var termEl = document.getElementById('bp-term');
    if (termEl) termEl.textContent = term || 'كل المنتجات';

    // pre-fill any search box with the current term
    document.querySelectorAll('[data-bp="searchbox"]').forEach(function (b) {
      b.value = term;
    });

    buildCats();
    buildSizes();
    ['bp-min', 'bp-max'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', render);
    });
    var apply = document.getElementById('bp-apply');
    if (apply) apply.addEventListener('click', function (e) { e.preventDefault(); render(); });
    var sort = document.getElementById('bp-sort');
    if (sort) sort.addEventListener('change', render);

    results.innerHTML = '';
    BP.searchProducts(term).then(function (rows) {
      all = rows || [];
      render();
    }).catch(function (e) {
      console.error('[search]', e);
      if (countEl) countEl.textContent = 'تعذر تحميل نتائج البحث';
    });
  });
})();
