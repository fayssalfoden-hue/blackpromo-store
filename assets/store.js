/* BLACK PROMO — shared storefront data layer.
 *
 * Every page loads this one file. Nothing here touches styling: the DOM
 * nodes it fills are cloned from markup that already exists in the page,
 * so the rendered result carries the original Stitch classes verbatim.
 *
 * Requires assets/config.js to define BP_CONFIG = {url, anonKey}.
 */
(function (global) {
  'use strict';

  var CFG = global.BP_CONFIG || {};
  var REST = CFG.url + '/rest/v1/';

  /* ---------------------------------------------------------------- *
   * REST
   * ---------------------------------------------------------------- */
  function headers(extra) {
    var h = {
      apikey: CFG.anonKey,
      Authorization: 'Bearer ' + (global.BP_TOKEN || CFG.anonKey),
      'Content-Type': 'application/json'
    };
    for (var k in (extra || {})) h[k] = extra[k];
    return h;
  }

  function api(path, opts) {
    opts = opts || {};
    return fetch(REST + path, {
      method: opts.method || 'GET',
      headers: headers(opts.headers),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      // Always read the body as text first. PostgREST returns an empty body
      // on 204 AND on some 2xx writes (no Prefer: return=representation), so
      // calling .json() unconditionally throws "Unexpected end of JSON input"
      // on a request that actually succeeded.
      return r.text().then(function (t) {
        if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + path + ' — ' + t);
        if (!t) return null;
        try { return JSON.parse(t); } catch (e) { return null; }
      });
    });
  }

  /* ---------------------------------------------------------------- *
   * Formatting
   * ---------------------------------------------------------------- */
  // The designs print prices as "12,500 دج" — comma thousands separator.
  function fmtNum(n) {
    var v = Math.round(Number(n) || 0);
    return v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function fmtPrice(n) { return fmtNum(n) + ' دج'; }

  /* ---------------------------------------------------------------- *
   * Product helpers
   * ---------------------------------------------------------------- */
  // Images arrive as a nested array; position 0 is the primary image.
  function imagesOf(p) {
    var imgs = (p.bp_product_images || []).slice().sort(function (a, b) {
      return (a.position || 0) - (b.position || 0);
    });
    return imgs.map(function (i) { return i.url; }).filter(Boolean);
  }
  function primaryImage(p) {
    var i = imagesOf(p);
    return i.length ? i[0] : '';
  }

  // Single source of truth for "is this product discounted".
  // discount_pct is a generated column: NULL unless there is a real
  // discount, so the badge can never appear without one.
  function hasDiscount(p) {
    return p.discount_pct !== null && p.discount_pct !== undefined &&
           p.sale_price !== null && p.sale_price !== undefined;
  }
  function effectivePrice(p) {
    return hasDiscount(p) ? Number(p.sale_price) : Number(p.price);
  }

  /* ---------------------------------------------------------------- *
   * Card rendering — clones the page's own card markup
   * ---------------------------------------------------------------- */
  function q(root, name) { return root.querySelector('[data-bp="' + name + '"]'); }

  function fillCard(node, p) {
    var link = q(node, 'link');
    if (link) link.setAttribute('href', 'product.html?id=' + encodeURIComponent(p.id));

    var img = q(node, 'img');
    if (img) {
      var src = primaryImage(p);
      if (src) {
        img.setAttribute('src', src);
        img.style.display = '';
        img.setAttribute('alt', p.name || '');
      } else {
        // No photo uploaded yet. An <img> with no src renders as a broken
        // icon plus alt text, which reads as a failure rather than an empty
        // slot — so hide the element and leave the container's own
        // background showing.
        img.removeAttribute('src');
        img.style.display = 'none';
        img.setAttribute('alt', '');
      }
    }

    var name = q(node, 'name');
    if (name) name.textContent = p.name || '';

    var price = q(node, 'price');
    if (price) price.textContent = fmtPrice(effectivePrice(p));

    var old = q(node, 'old');
    var badge = q(node, 'badge');
    if (hasDiscount(p)) {
      if (old) { old.textContent = fmtPrice(p.price); old.classList.remove('hidden'); }
      if (badge) { badge.textContent = '-' + p.discount_pct + '%'; badge.classList.remove('hidden'); }
    } else {
      // No discounted price set => no strikethrough and no badge at all.
      if (old) { old.textContent = ''; old.classList.add('hidden'); }
      if (badge) { badge.textContent = ''; badge.classList.add('hidden'); }
    }
    return node;
  }

  // Take the page's own first card as the template, so rendered cards carry
  // the original design's markup rather than anything retyped here.
  function cardTemplate(scope) {
    var el = (scope || document).querySelector('[data-bp="card"]');
    return el ? el.cloneNode(true) : null;
  }

  function cardFrom(tpl, p) {
    if (!tpl) return null;
    return fillCard(tpl.cloneNode(true), p);
  }

  // Render a flat product list into a container using its own first card.
  function renderInto(container, products) {
    if (!container) return;
    var tpl = cardTemplate(container);
    container.innerHTML = '';
    (products || []).forEach(function (p) {
      var c = cardFrom(tpl, p);
      if (c) container.appendChild(c);
    });
    return tpl;
  }

  /* ---------------------------------------------------------------- *
   * Bands / carousels — owner-managed, per page
   * ---------------------------------------------------------------- */
  var PRODUCT_SELECT =
    'id,name,description,price,sale_price,discount_pct,gender,category,stock,' +
    'colors,sizes,is_active,bp_product_images(url,position)';

  function loadBands(page) {
    var sel = 'id,title,page,position,product_limit,' +
              'bp_band_products(position,bp_products(' + PRODUCT_SELECT + '))';
    return api('bp_bands?select=' + encodeURIComponent(sel) +
               '&page=eq.' + encodeURIComponent(page) +
               '&is_active=is.true&order=position.asc,id.asc');
  }

  function bandProducts(band) {
    var rows = (band.bp_band_products || []).slice().sort(function (a, b) {
      return (a.position || 0) - (b.position || 0);
    });
    var out = [];
    rows.forEach(function (r) {
      var p = r.bp_products;
      if (p && p.is_active) out.push(p);
    });
    // NULL product_limit means "show everything linked" — no hardcoded cap.
    if (band.product_limit) out = out.slice(0, band.product_limit);
    return out;
  }

  // Renders every band configured for `page`, in the owner's chosen order,
  // by cloning the page's own first band section and its own first card.
  // The static Stitch bands are the templates and are then removed.
  function renderBands(page) {
    var slots = Array.prototype.slice.call(
      document.querySelectorAll('[data-bp="band-slot"]'));
    if (!slots.length) return Promise.resolve();

    var source = document.querySelector('[data-bp-template="1"]') || slots[0];
    var bandTpl = source.cloneNode(true);
    bandTpl.removeAttribute('data-bp-template');
    bandTpl.removeAttribute('data-bp');
    var cardTpl = cardTemplate(bandTpl);

    // Anchor the insertion point, then drop every static band.
    var anchor = document.createComment('bp-bands');
    slots[0].parentNode.insertBefore(anchor, slots[0]);
    slots.forEach(function (s) { s.parentNode.removeChild(s); });

    return loadBands(page).then(function (bands) {
      (bands || []).forEach(function (band) {
        var items = bandProducts(band);
        if (!items.length) return;      // an empty band renders nothing at all
        var section = bandTpl.cloneNode(true);

        var title = q(section, 'band-title');
        if (title) {
          title.textContent = band.title || '';
          // The design's decorative sub-caption is not an owner-set field,
          // so it would otherwise repeat verbatim under every band.
          var sub = title.parentNode.querySelector('p');
          if (sub) sub.parentNode.removeChild(sub);
        }

        var track = q(section, 'band-track');
        if (track) {
          track.innerHTML = '';
          items.forEach(function (p) {
            var c = cardFrom(cardTpl, p);
            if (c) track.appendChild(c);
          });
          wireCarousel(section, track);
        }
        anchor.parentNode.insertBefore(section, anchor);
      });
    }).catch(function (e) {
      console.error('[bands]', e);
    });
  }

  // The arrows exist in the design but were decorative. Wire them without
  // changing any markup.
  function wireCarousel(section, track) {
    var btns = section.querySelectorAll('button');
    if (btns.length < 2) return;
    function step(dir) {
      var item = track.querySelector('.carousel-item');
      var w = item ? item.getBoundingClientRect().width + 24 : 300;
      track.scrollBy({ left: dir * w, behavior: 'smooth' });
    }
    // In RTL the visual "forward" arrow scrolls toward negative scrollLeft.
    btns[0].addEventListener('click', function () { step(-1); });
    btns[1].addEventListener('click', function () { step(1); });
  }

  /* ---------------------------------------------------------------- *
   * Catalogue queries
   * ---------------------------------------------------------------- */
  function listProducts(filters) {
    var qs = 'bp_products?select=' + encodeURIComponent(PRODUCT_SELECT) +
             '&is_active=is.true';
    (filters || []).forEach(function (f) { qs += '&' + f; });
    // id tiebreaker: rows created in one statement share created_at,
    // and without it PostgREST row order is not stable between loads.
    return api(qs + '&order=created_at.desc,id.asc');
  }

  function getProduct(id) {
    return api('bp_products?select=' + encodeURIComponent(PRODUCT_SELECT) +
               '&id=eq.' + encodeURIComponent(id) + '&limit=1')
      .then(function (rows) { return (rows && rows[0]) || null; });
  }

  // Broad search: name OR description, no category pre-filter.
  // Normalisation happens server-side in bp_search_products.
  function searchProducts(term) {
    return api('rpc/bp_search_products', {
      method: 'POST', body: { q: term || '' }
    }).then(function (rows) {
      if (!rows || !rows.length) return [];
      var ids = rows.map(function (r) { return r.id; });
      // Re-read with images embedded (the RPC returns the base table only).
      return listProducts(['id=in.(' + ids.join(',') + ')']).then(function (full) {
        var byId = {};
        full.forEach(function (p) { byId[p.id] = p; });
        return ids.map(function (i) { return byId[i]; }).filter(Boolean);
      });
    });
  }

  function loadWilayas() {
    return api('bp_wilayas?select=code,name_ar,name_fr,home_fee,stopdesk_fee&order=code.asc');
  }

  /* ---------------------------------------------------------------- *
   * Search boxes: Enter (or the icon) goes to the results page.
   * ---------------------------------------------------------------- */
  function wireSearchBoxes() {
    var boxes = document.querySelectorAll('[data-bp="searchbox"]');
    Array.prototype.forEach.call(boxes, function (box) {
      box.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          go(box.value);
        }
      });
      // The magnifier sits next to the field in the design.
      var icon = box.parentNode && box.parentNode.querySelector('.material-symbols-outlined');
      if (icon) {
        icon.style.cursor = 'pointer';
        icon.addEventListener('click', function () { go(box.value); });
      }
    });
    function go(term) {
      var t = (term || '').trim();
      window.location.href = 'search.html' + (t ? '?q=' + encodeURIComponent(t) : '');
    }
  }

  /* ---------------------------------------------------------------- *
   * Export
   * ---------------------------------------------------------------- */
  global.BP = {
    api: api,
    fmtNum: fmtNum,
    fmtPrice: fmtPrice,
    imagesOf: imagesOf,
    primaryImage: primaryImage,
    hasDiscount: hasDiscount,
    effectivePrice: effectivePrice,
    fillCard: fillCard,
    cardFrom: cardFrom,
    cardTemplate: cardTemplate,
    renderInto: renderInto,
    wireSearchBoxes: wireSearchBoxes,
    renderBands: renderBands,
    loadBands: loadBands,
    bandProducts: bandProducts,
    listProducts: listProducts,
    getProduct: getProduct,
    searchProducts: searchProducts,
    loadWilayas: loadWilayas,
    PRODUCT_SELECT: PRODUCT_SELECT,
    q: q
  };
})(window);
