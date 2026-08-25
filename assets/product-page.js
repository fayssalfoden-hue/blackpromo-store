/* Product detail + order confirmation.
 *
 * Delivery pricing rule that matters: a NULL fee is not a free delivery and
 * not a zero. It means nobody has supplied that price, so the option is
 * disabled and says so. Five wilayas have no price at all; In Guezzam and
 * El Meghaier have no stopdesk price.
 */
(function () {
  'use strict';

  var product = null;
  var wilayas = [];
  var current = null;          // selected wilaya row
  var UNAVAILABLE = 'غير متوفر حالياً';

  function el(id) { return document.getElementById(id); }
  function param(n) { return new URLSearchParams(location.search).get(n) || ''; }

  function setStatus(msg, ok) {
    var s = el('bp-status');
    if (!s) return;
    s.textContent = msg || '';
    s.classList.toggle('hidden', !msg);
    s.style.color = ok ? '' : '#ba1a1a';
  }

  /* ------------------------------------------------------------------ *
   * Images
   * ------------------------------------------------------------------ */
  function paintImages() {
    var imgs = BP.imagesOf(product);
    var main = el('bp-main-image');
    if (main) {
      if (imgs.length) {
        main.setAttribute('src', imgs[0]);
        main.style.display = '';
        main.setAttribute('alt', product.name || '');
      } else {
        main.removeAttribute('src');
        main.style.display = 'none';   // empty slot, not a broken image
        main.setAttribute('alt', '');
      }
    }
    var host = el('bp-thumbs');
    if (!host) return;
    host.innerHTML = '';
    // A single image needs no gallery.
    if (imgs.length < 2) return;
    imgs.forEach(function (url, i) {
      var b = document.createElement('button');
      b.type = 'button';
      // Same frame language as the main image container.
      b.className = 'aspect-square overflow-hidden rounded-lg bg-surface-container-high ' +
                    'border border-outline-variant/20 hover:border-primary transition-colors';
      if (i === 0) b.className += ' border-primary';
      var im = document.createElement('img');
      im.className = 'w-full h-full object-cover';
      im.src = url;
      im.alt = (product.name || '') + ' ' + (i + 1);
      b.appendChild(im);
      b.addEventListener('click', function () {
        if (main) main.setAttribute('src', url);
        host.querySelectorAll('button').forEach(function (x) {
          x.classList.remove('border-primary');
        });
        b.classList.add('border-primary');
      });
      host.appendChild(b);
    });
  }

  /* ------------------------------------------------------------------ *
   * Price / discount
   * ------------------------------------------------------------------ */
  function paintPrice() {
    if (el('bp-name')) el('bp-name').textContent = product.name || '';
    if (el('bp-desc')) el('bp-desc').textContent = product.description || '';
    if (el('bp-price')) el('bp-price').textContent = BP.fmtPrice(BP.effectivePrice(product));

    var old = el('bp-old'), pct = el('bp-pct');
    var badge = document.querySelector('[data-bp="badge"]');
    if (BP.hasDiscount(product)) {
      if (old) { old.textContent = BP.fmtPrice(product.price); old.classList.remove('hidden'); }
      if (pct) { pct.textContent = '-' + product.discount_pct + '%'; pct.classList.remove('hidden'); }
      if (badge) { badge.textContent = '-' + product.discount_pct + '%'; badge.classList.remove('hidden'); }
    } else {
      if (old) old.classList.add('hidden');
      if (pct) pct.classList.add('hidden');
      if (badge) badge.classList.add('hidden');
    }
  }

  /* ------------------------------------------------------------------ *
   * Colours + sizes, from what the owner set on THIS product
   * ------------------------------------------------------------------ */
  function paintColors() {
    var host = el('bp-colors');
    if (!host) return;
    var tpl = host.querySelector('label');
    var colors = (product.colors || []).filter(Boolean);
    if (!tpl) return;
    host.innerHTML = '';
    if (!colors.length) {
      // No colours set for this product: hide the whole block rather than
      // show an empty selector.
      var block = host.closest('div.space-y-3') || host.parentNode;
      if (block) block.classList.add('hidden');
      return;
    }
    colors.forEach(function (hex, i) {
      var row = tpl.cloneNode(true);
      var input = row.querySelector('input');
      var sw = row.querySelector('span');
      if (input) {
        input.value = hex;
        input.name = 'color';
        input.checked = (i === 0);
      }
      if (sw) {
        // Drop the design's hardcoded swatch colour, keep every other class.
        sw.setAttribute('class', (sw.getAttribute('class') || '')
          .split(/\s+/).filter(function (c) { return c.indexOf('bg-[') !== 0 && c !== 'bg-black'; })
          .join(' '));
        sw.style.backgroundColor = hex;
      }
      host.appendChild(row);
    });
  }

  function paintSizes() {
    var host = el('bp-sizes');
    if (!host) return;
    var tpl = host.querySelector('label');
    var sizes = (product.sizes || []).filter(Boolean);
    if (!tpl) return;
    host.innerHTML = '';
    if (!sizes.length) {
      var block = host.closest('div.space-y-3') || host.parentNode;
      if (block) block.classList.add('hidden');
      return;
    }
    sizes.forEach(function (s, i) {
      var row = tpl.cloneNode(true);
      var input = row.querySelector('input');
      var span = row.querySelector('span');
      if (input) { input.value = s; input.name = 'size'; input.checked = (i === 0); }
      if (span) span.textContent = s;
      host.appendChild(row);
    });
  }

  /* ------------------------------------------------------------------ *
   * Wilaya + delivery
   * ------------------------------------------------------------------ */
  function paintWilayas() {
    var sel = document.getElementById('wilaya');
    if (!sel) return;
    wilayas.forEach(function (w) {
      var o = document.createElement('option');
      o.value = String(w.code);
      var unpriced = (w.home_fee === null && w.stopdesk_fee === null);
      o.textContent = w.code + ' - ' + w.name_ar +
        (unpriced ? ' (سعر التوصيل غير محدد بعد)' : '');
      if (unpriced) o.disabled = true;   // never guess a price
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () {
      current = wilayas.filter(function (w) {
        return String(w.code) === sel.value;
      })[0] || null;
      paintCommunes();
      paintDelivery();
      paintSummary();
    });
  }

  // The commune dropdown is the design's own <select>; its options come from
  // bp_communes for the chosen wilaya. Until a wilaya is picked there is
  // nothing honest to list, so it stays disabled and says why.
  function paintCommunes() {
    var sel = document.getElementById('baladiya');
    if (!sel) return;
    sel.innerHTML = '';
    function placeholder(text) {
      var o = document.createElement('option');
      o.value = ''; o.disabled = true; o.selected = true; o.textContent = text;
      sel.appendChild(o);
    }
    if (!current) {
      placeholder('اختر الولاية أولاً');
      sel.disabled = true;
      return;
    }
    placeholder('جاري التحميل...');
    sel.disabled = true;
    BP.api('bp_communes?select=name_ar&wilaya_code=eq.' + current.code +
           '&order=name_ar.asc')
      .then(function (rows) {
        sel.innerHTML = '';
        if (!rows || !rows.length) {
          // No commune list for this wilaya: say so rather than offer nothing.
          placeholder('لا توجد بلديات مسجلة لهذه الولاية');
          sel.disabled = true;
          return;
        }
        placeholder('اختر البلدية');
        rows.forEach(function (c) {
          var o = document.createElement('option');
          o.value = c.name_ar;
          o.textContent = c.name_ar;
          sel.appendChild(o);
        });
        sel.disabled = false;
      })
      .catch(function (e) {
        console.error('[communes]', e);
        sel.innerHTML = '';
        placeholder('تعذر تحميل البلديات');
        sel.disabled = true;
      });
  }

  function deliveryRadios() {
    return {
      home: document.querySelector('input[name="deliveryMethod"][value="home"]'),
      desk: document.querySelector('input[name="deliveryMethod"][value="desk"]')
    };
  }

  function setRow(row, input, fee, baseText) {
    var note = row === 'home' ? el('bp-home-note') : el('bp-desk-note');
    var label = row === 'home' ? el('bp-home-row') : el('bp-desk-row');
    var available = (fee !== null && fee !== undefined);
    if (input) {
      input.disabled = !available;
      if (!available) input.checked = false;
    }
    if (note) {
      if (available) {
        note.textContent = baseText + ' (' + BP.fmtNum(fee) + ' د.ج)';
      } else if (!current) {
        // No wilaya chosen yet — the price is simply not known yet, which is
        // a different statement from "this option does not exist here".
        note.textContent = baseText + ' — اختر الولاية لعرض السعر';
      } else {
        note.textContent = baseText + ' — ' + UNAVAILABLE;
      }
    }
    if (label) {
      label.classList.toggle('opacity-50', !available);
      label.classList.toggle('cursor-not-allowed', !available);
      label.classList.toggle('cursor-pointer', available);
    }
    return available;
  }

  function paintDelivery() {
    var r = deliveryRadios();
    var homeFee = current ? current.home_fee : null;
    var deskFee = current ? current.stopdesk_fee : null;
    var homeOk = setRow('home', r.home, homeFee, 'يصلك المنتج حتى باب منزلك');
    var deskOk = setRow('desk', r.desk, deskFee, 'استلام من أقرب مكتب في ولايتك');
    // Select the first option that actually has a price.
    if (r.home && homeOk && !(r.desk && r.desk.checked)) r.home.checked = true;
    else if (r.desk && deskOk && !homeOk) r.desk.checked = true;
  }

  function chosenDelivery() {
    var r = deliveryRadios();
    if (r.home && r.home.checked && !r.home.disabled) {
      return { type: 'home', fee: current && current.home_fee };
    }
    if (r.desk && r.desk.checked && !r.desk.disabled) {
      return { type: 'stopdesk', fee: current && current.stopdesk_fee };
    }
    return { type: null, fee: null };
  }

  function paintSummary() {
    var item = BP.effectivePrice(product);
    var d = chosenDelivery();
    if (el('bp-sum-item')) el('bp-sum-item').textContent = BP.fmtPrice(item);
    if (el('deliveryCost')) {
      el('deliveryCost').textContent = (d.fee === null || d.fee === undefined)
        ? '—' : BP.fmtPrice(d.fee);
    }
    if (el('bp-sum-total')) {
      el('bp-sum-total').textContent = (d.fee === null || d.fee === undefined)
        ? BP.fmtPrice(item) : BP.fmtPrice(item + Number(d.fee));
    }
  }

  /* ------------------------------------------------------------------ *
   * Submit
   * ------------------------------------------------------------------ */
  function submit() {
    var first = (document.getElementById('firstName') || {}).value || '';
    var last = (document.getElementById('lastName') || {}).value || '';
    var phone = (document.getElementById('phone') || {}).value || '';
    var commune = (document.getElementById('baladiya') || {}).value || '';
    var d = chosenDelivery();

    if (!first.trim()) return setStatus('الرجاء إدخال الاسم');
    if (!phone.trim()) return setStatus('الرجاء إدخال رقم الهاتف');
    if (!current) return setStatus('الرجاء اختيار الولاية');
    if (!commune.trim()) return setStatus('الرجاء اختيار البلدية');
    if (!d.type || d.fee === null || d.fee === undefined) {
      return setStatus('الرجاء اختيار طريقة توصيل متوفرة لهذه الولاية');
    }

    var colorInput = document.querySelector('input[name="color"]:checked');
    var sizeInput = document.querySelector('input[name="size"]:checked');
    var needColor = (product.colors || []).length > 0;
    var needSize = (product.sizes || []).length > 0;
    if (needColor && !colorInput) return setStatus('الرجاء اختيار اللون');
    if (needSize && !sizeInput) return setStatus('الرجاء اختيار المقاس');

    // No price is sent. bp_place_order reads the unit price from the product
    // and the delivery fee from the wilaya table, so neither can be tampered
    // with here, and it returns only the new order number — the order book
    // itself stays unreadable to customers.
    var body = {
      p_product_id: product.id,
      p_name: first.trim(),
      p_last: last.trim(),
      p_phone: phone.trim(),
      p_wilaya: current.code,
      p_commune: commune.trim(),
      p_delivery_type: d.type,
      p_color: colorInput ? colorInput.value : null,
      p_size: sizeInput ? sizeInput.value : null,
      p_qty: 1
    };

    var btn = el('bp-submit');
    if (btn) { btn.disabled = true; btn.style.opacity = '0.6'; }
    setStatus('جاري إرسال الطلب...', true);

    BP.api('rpc/bp_place_order', { method: 'POST', body: body })
      .then(function (no) {
        setStatus('تم تسجيل طلبك بنجاح' + (no ? ' — رقم الطلب ' + no : '') +
                  '. سيتم الاتصال بك لتأكيد الطلب.', true);
        if (btn) btn.textContent = 'تم إرسال الطلب';
      }).catch(function (e) {
        console.error('[order]', e);
        setStatus('تعذر إرسال الطلب، الرجاء المحاولة مرة أخرى');
        if (btn) { btn.disabled = false; btn.style.opacity = ''; }
      });
  }

  /* ------------------------------------------------------------------ *
   * Similar products
   * ------------------------------------------------------------------ */
  function paintSimilar() {
    var host = el('bp-similar');
    if (!host) return;
    var tpl = BP.cardTemplate(host);
    BP.listProducts(['gender=eq.' + product.gender]).then(function (rows) {
      var list = (rows || []).filter(function (p) { return p.id !== product.id; }).slice(0, 8);
      host.innerHTML = '';
      if (!list.length) {
        var sec = host.closest('section');
        if (sec) sec.classList.add('hidden');
        return;
      }
      list.forEach(function (p) {
        var c = BP.cardFrom(tpl, p);
        if (c) host.appendChild(c);
      });
    }).catch(function (e) { console.error('[similar]', e); });
  }

  /* ------------------------------------------------------------------ */
  document.addEventListener('DOMContentLoaded', function () {
    BP.wireSearchBoxes();
    var id = param('id');
    if (!id) { location.replace('index.html'); return; }

    Promise.all([BP.getProduct(id), BP.loadWilayas()]).then(function (res) {
      product = res[0];
      wilayas = res[1] || [];
      if (!product) {
        setStatus('هذا المنتج غير متوفر');
        return;
      }
      document.title = product.name + ' - BLACK PROMO';
      paintImages();
      paintPrice();
      paintColors();
      paintSizes();
      paintWilayas();
      paintCommunes();
      paintDelivery();
      paintSummary();
      paintSimilar();

      document.querySelectorAll('input[name="deliveryMethod"]').forEach(function (r) {
        r.addEventListener('change', paintSummary);
      });
      var btn = el('bp-submit');
      if (btn) btn.addEventListener('click', function (e) { e.preventDefault(); submit(); });
    }).catch(function (e) {
      console.error('[product]', e);
      setStatus('تعذر تحميل بيانات المنتج');
    });
  });
})();
