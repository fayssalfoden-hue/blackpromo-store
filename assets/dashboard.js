/* Owner dashboard: products, orders, bands.
 *
 * All new UI is composed from class strings that already exist in the
 * dashboard export (card shell, table header, chips, primary button), so the
 * new screens read as the same design rather than a second one.
 */
(function () {
  'use strict';

  var BUCKET = 'bp-product-images';
  var SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
  var GENDERS = [['men', 'رجالي'], ['women', 'نسائي'], ['unisex', 'للجميع']];
  var CATS = [['casual', 'كاجوال'], ['sport', 'رياضي'], ['formal', 'رسمي']];
  var PAGES = [['home', 'الصفحة الرئيسية'], ['men', 'صفحة الرجال'], ['women', 'صفحة النساء']];
  var STATUSES = [['new', 'جديد'], ['confirmed', 'مؤكد'], ['shipped', 'تم الإرسال']];

  // Class vocabulary reused from the export.
  var C = {
    card: 'bg-surface-container-lowest border border-outline-variant/30 rounded-lg ' +
          'overflow-hidden shadow-[0px_4px_20px_rgba(0,0,0,0.02)]',
    thead: 'bg-surface-container-low border-b border-outline-variant/30',
    th: 'py-4 px-6 font-label-caps text-label-caps text-on-surface-variant',
    td: 'py-4 px-6',
    tr: 'border-b border-outline-variant/10 hover:bg-primary/5 transition-colors',
    btn: 'bg-primary text-on-primary px-6 py-3 font-label-caps text-label-caps ' +
         'rounded-none hover:bg-surface-tint transition-colors',
    btnGhost: 'px-4 py-2 border border-outline-variant/30 rounded-DEFAULT ' +
              'font-label-caps text-label-caps text-on-surface-variant ' +
              'hover:bg-surface-container transition-colors',
    input: 'w-full bg-surface-container-lowest border border-outline-variant/50 ' +
           'rounded-DEFAULT px-3 py-2 font-body-md focus:border-primary focus:ring-0',
    label: 'block font-label-caps text-label-caps text-on-surface-variant mb-2',
    chip: 'inline-block px-3 py-1 bg-surface-container rounded-full text-[12px] font-label-caps',
    chipOutline: 'inline-block px-3 py-1 border border-outline-variant/30 ' +
                 'rounded-full text-[12px] font-label-caps'
  };

  var products = [], bands = [], orders = [], rowTpl = null, view = 'products';

  function el(id) { return document.getElementById(id); }
  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function fmt(n) { return BP.fmtPrice(n); }

  /* ================================================================== *
   * Data
   * ================================================================== */
  function loadProducts() {
    return BP.api('bp_products?select=' + encodeURIComponent(
      BP.PRODUCT_SELECT + ',bp_band_products(band_id)') + '&order=created_at.desc,id.asc');
  }
  function loadBands() {
    return BP.api('bp_bands?select=id,title,page,position,product_limit,is_active,' +
                  'bp_band_products(product_id,position)&order=page.asc,position.asc,id.asc');
  }
  function loadOrders() {
    return BP.api('bp_orders?select=*,bp_wilayas(name_ar)&order=created_at.desc,id.asc');
  }

  function refresh() {
    return Promise.all([loadProducts(), loadBands()]).then(function (r) {
      products = r[0] || [];
      bands = r[1] || [];
    });
  }

  /* ================================================================== *
   * Storage upload
   * ================================================================== */
  function upload(file) {
    var safe = String(file.name).replace(/[^\w.\-]/g, '_');
    var path = Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '_' + safe;
    return fetch(BP_CONFIG.url + '/storage/v1/object/' + BUCKET + '/' + path, {
      method: 'POST',
      headers: {
        apikey: BP_CONFIG.anonKey,
        Authorization: 'Bearer ' + (window.BP_TOKEN || BP_CONFIG.anonKey),
        'Content-Type': file.type || 'application/octet-stream',
        'x-upsert': 'true'
      },
      body: file
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error('upload: ' + t); });
      return BP_CONFIG.url + '/storage/v1/object/public/' + BUCKET + '/' + path;
    });
  }

  /* ================================================================== *
   * View switching
   * ================================================================== */
  function show(next) {
    view = next;
    el('bp-products-view').classList.toggle('hidden', next !== 'products');
    el('bp-orders-view').classList.toggle('hidden', next !== 'orders');
    el('bp-bands-view').classList.toggle('hidden', next !== 'bands');
    var titles = { products: 'إدارة المنتجات', orders: 'إدارة الطلبات', bands: 'إدارة الكاروسيل' };
    if (el('bp-title')) el('bp-title').textContent = titles[next];
    var add = el('bp-add');
    if (add) {
      add.classList.toggle('hidden', next === 'orders');
      var lbl = add.childNodes[add.childNodes.length - 1];
      if (lbl) lbl.textContent = next === 'bands' ? ' إضافة شريط جديد ' : ' إضافة منتج جديد ';
    }
    if (next === 'products') renderProducts();
    if (next === 'orders') renderOrders();
    if (next === 'bands') renderBands();
  }

  /* ================================================================== *
   * Products table
   * ================================================================== */
  function renderProducts() {
    var body = el('bp-tbody');
    body.innerHTML = '';
    products.forEach(function (p) {
      var tr = rowTpl.cloneNode(true);
      tr.removeAttribute('data-bp');
      var img = tr.querySelector('[data-bp="img"]');
      if (img) {
        var src = BP.primaryImage(p);
        if (src) { img.setAttribute('src', src); img.style.display = ''; }
        else { img.removeAttribute('src'); img.style.display = 'none'; }
      }
      tr.querySelector('[data-bp="name"]').textContent = p.name;
      var g = tr.querySelector('[data-bp="gender"]');
      var c = tr.querySelector('[data-bp="category"]');
      if (g) g.textContent = (GENDERS.filter(function (x) { return x[0] === p.gender; })[0] || ['', p.gender])[1];
      if (c) c.textContent = (CATS.filter(function (x) { return x[0] === p.category; })[0] || ['', p.category])[1];

      var price = tr.querySelector('[data-bp="price"]');
      if (price) {
        // keep "3,400 دج" from breaking across lines
        price.className = (price.className || '') + ' whitespace-nowrap';
        price.innerHTML = '';
        if (BP.hasDiscount(p)) {
          price.appendChild(h('span', 'font-bold', fmt(p.sale_price)));
          price.appendChild(h('span', 'text-outline line-through mr-2 text-[13px] whitespace-nowrap', fmt(p.price)));
          price.appendChild(h('span',
            'mr-2 px-2 py-1 bg-[#D4AF37] text-[#081217] font-label-caps text-[10px] rounded',
            '-' + p.discount_pct + '%'));
        } else {
          price.textContent = fmt(p.price);
        }
      }
      var stock = tr.querySelector('[data-bp="stock"]');
      if (stock) {
        stock.textContent = p.stock;
        stock.className = p.stock <= 5 ? 'text-error font-bold' : 'text-on-surface';
      }
      tr.querySelector('[data-bp="edit"]').addEventListener('click', function () { editProduct(p); });
      tr.querySelector('[data-bp="delete"]').addEventListener('click', function () { delProduct(p); });
      body.appendChild(tr);
    });
    if (el('bp-tablefoot')) {
      el('bp-tablefoot').textContent = products.length
        ? 'عرض ' + products.length + ' منتج' : 'لا توجد منتجات بعد';
    }
  }

  function delProduct(p) {
    if (!confirm('حذف المنتج "' + p.name + '"؟')) return;
    BP.api('bp_products?id=eq.' + p.id, { method: 'DELETE' })
      .then(refresh).then(renderProducts)
      .catch(function (e) { alert('تعذر الحذف: ' + e.message); });
  }

  /* ================================================================== *
   * Product editor
   * ================================================================== */
  function editProduct(p) {
    var isNew = !p;
    var draft = p ? JSON.parse(JSON.stringify(p)) : {
      name: '', description: '', price: '', sale_price: null, gender: 'unisex',
      category: 'casual', stock: 0, colors: [], sizes: [], is_active: true
    };
    var imgs = p ? BP.imagesOf(p) : [];
    var linked = p ? (p.bp_band_products || []).map(function (b) { return b.band_id; }) : [];

    var host = el('bp-editor');
    host.innerHTML = '';
    host.classList.remove('hidden');

    var panel = h('div', C.card + ' max-w-3xl mx-auto p-8 space-y-6');
    panel.appendChild(h('h3', 'font-display-lg text-headline-md text-primary',
      isNew ? 'إضافة منتج جديد' : 'تعديل المنتج'));

    function field(label, node) {
      var w = h('div', '');
      w.appendChild(h('label', C.label, label));
      w.appendChild(node);
      return w;
    }
    function input(val, type) {
      var i = document.createElement('input');
      i.className = C.input;
      i.type = type || 'text';
      i.value = (val === null || val === undefined) ? '' : val;
      return i;
    }
    function select(opts, val) {
      var s = document.createElement('select');
      s.className = C.input;
      opts.forEach(function (o) {
        var op = document.createElement('option');
        op.value = o[0]; op.textContent = o[1];
        if (o[0] === val) op.selected = true;
        s.appendChild(op);
      });
      return s;
    }

    var fName = input(draft.name);
    var fDesc = document.createElement('textarea');
    fDesc.className = C.input; fDesc.rows = 3; fDesc.value = draft.description || '';
    var fPrice = input(draft.price, 'number');
    var fSale = input(draft.sale_price, 'number');
    var fGender = select(GENDERS, draft.gender);
    var fCat = select(CATS, draft.category);
    var fStock = input(draft.stock, 'number');

    // --- discount preview: shows exactly what the storefront will show.
    var pctNote = h('p', 'font-body-md text-[13px] text-on-surface-variant mt-2', '');
    function updatePct() {
      var base = parseFloat(fPrice.value), sale = parseFloat(fSale.value);
      if (!fSale.value.trim()) {
        pctNote.textContent = 'لا يوجد سعر تخفيض — لن تظهر أي شارة ولا سعر مشطوب.';
        pctNote.style.color = '';
        return;
      }
      if (isNaN(base) || isNaN(sale) || base <= 0) {
        pctNote.textContent = 'أدخل السعر الأصلي وسعر التخفيض.'; pctNote.style.color = '';
        return;
      }
      if (sale >= base) {
        pctNote.textContent = 'سعر التخفيض يجب أن يكون أقل من السعر الأصلي.';
        pctNote.style.color = '#ba1a1a';
        return;
      }
      pctNote.textContent = 'نسبة التخفيض المحسوبة تلقائياً: -' +
        Math.round(((base - sale) / base) * 100) + '%';
      pctNote.style.color = '';
    }
    fPrice.addEventListener('input', updatePct);
    fSale.addEventListener('input', updatePct);

    var grid = h('div', 'grid grid-cols-1 md:grid-cols-2 gap-gutter');
    grid.appendChild(field('الاسم', fName));
    grid.appendChild(field('المخزون', fStock));
    grid.appendChild(field('السعر الأصلي (دج)', fPrice));
    var saleWrap = field('سعر التخفيض (دج) — اتركه فارغاً لإلغاء التخفيض', fSale);
    saleWrap.appendChild(pctNote);
    grid.appendChild(saleWrap);
    grid.appendChild(field('الفئة (رجالي / نسائي)', fGender));
    grid.appendChild(field('النوع', fCat));
    panel.appendChild(grid);
    panel.appendChild(field('الوصف', fDesc));

    /* ---- colours ---- */
    var colorHost = h('div', 'flex flex-wrap items-center gap-3');
    function paintColors() {
      colorHost.innerHTML = '';
      draft.colors.forEach(function (hex, i) {
        var chip = h('div', 'flex items-center gap-2 border border-outline-variant/30 ' +
                            'rounded-DEFAULT px-2 py-1');
        var dot = h('span', 'block w-6 h-6 rounded-full border border-outline-variant/50');
        dot.style.backgroundColor = hex;
        chip.appendChild(dot);
        chip.appendChild(h('span', 'font-body-md text-[13px]', hex));
        var x = h('button', 'text-on-surface-variant hover:text-error', '✕');
        x.type = 'button';
        x.addEventListener('click', function () {
          draft.colors.splice(i, 1); paintColors();
        });
        chip.appendChild(x);
        colorHost.appendChild(chip);
      });
      var picker = document.createElement('input');
      picker.type = 'color'; picker.value = '#000000';
      picker.className = 'w-10 h-10 border border-outline-variant/30 rounded-DEFAULT bg-transparent';
      var hexIn = input('', 'text');
      hexIn.placeholder = '#000000';
      hexIn.className = C.input + ' w-32';
      var add = h('button', C.btnGhost, 'إضافة لون');
      add.type = 'button';
      add.addEventListener('click', function () {
        var v = (hexIn.value.trim() || picker.value).toLowerCase();
        if (!/^#[0-9a-f]{6}$/.test(v)) { alert('أدخل كود لون صحيح مثل #1a2b3c'); return; }
        if (draft.colors.indexOf(v) === -1) draft.colors.push(v);
        hexIn.value = ''; paintColors();
      });
      colorHost.appendChild(picker);
      colorHost.appendChild(hexIn);
      colorHost.appendChild(add);
    }
    paintColors();
    panel.appendChild(field('الألوان المتوفرة (تظهر كدوائر في صفحة تأكيد الطلب)', colorHost));

    /* ---- sizes ---- */
    var sizeHost = h('div', 'flex flex-wrap gap-2');
    SIZES.forEach(function (s) {
      var b = h('button', '', s);
      b.type = 'button';
      function paint() {
        var on = draft.sizes.indexOf(s) !== -1;
        b.className = on
          ? 'w-12 h-10 bg-primary text-on-primary border border-primary rounded-DEFAULT font-label-caps'
          : 'w-12 h-10 border border-outline-variant rounded-DEFAULT font-label-caps ' +
            'hover:border-primary transition-colors';
      }
      b.addEventListener('click', function () {
        var i = draft.sizes.indexOf(s);
        if (i === -1) draft.sizes.push(s); else draft.sizes.splice(i, 1);
        paint();
      });
      paint();
      sizeHost.appendChild(b);
    });
    panel.appendChild(field('المقاسات المتوفرة (تُستعمل في الفلترة وفي صفحة الطلب)', sizeHost));

    /* ---- images ---- */
    var imgHost = h('div', 'grid grid-cols-4 gap-4');
    function paintImgs() {
      imgHost.innerHTML = '';
      imgs.forEach(function (url, i) {
        var cell = h('div', 'relative aspect-square border border-outline-variant/30 ' +
                            'rounded-DEFAULT overflow-hidden');
        var im = document.createElement('img');
        im.src = url; im.className = 'w-full h-full object-cover';
        cell.appendChild(im);
        if (i === 0) {
          cell.appendChild(h('span', 'absolute bottom-0 inset-x-0 bg-primary text-on-primary ' +
                                     'font-label-caps text-[10px] text-center py-1', 'الصورة الرئيسية'));
        }
        var x = h('button', 'absolute top-1 left-1 bg-error text-on-error w-6 h-6 ' +
                            'rounded-full font-label-caps text-[12px]', '✕');
        x.type = 'button';
        x.addEventListener('click', function () { imgs.splice(i, 1); paintImgs(); });
        cell.appendChild(x);
        if (i > 0) {
          var up = h('button', 'absolute top-1 right-1 bg-primary text-on-primary w-6 h-6 ' +
                               'rounded-full font-label-caps text-[12px]', '↑');
          up.type = 'button';
          up.title = 'اجعلها الصورة الرئيسية';
          up.addEventListener('click', function () {
            imgs.splice(0, 0, imgs.splice(i, 1)[0]); paintImgs();
          });
          cell.appendChild(up);
        }
        imgHost.appendChild(cell);
      });
      var pick = h('label', 'aspect-square border border-dashed border-outline-variant ' +
                           'rounded-DEFAULT flex items-center justify-center cursor-pointer ' +
                           'text-on-surface-variant font-label-caps text-[12px] hover:border-primary');
      pick.textContent = '+ صور';
      var fi = document.createElement('input');
      fi.type = 'file'; fi.accept = 'image/*'; fi.multiple = true; fi.className = 'hidden';
      fi.addEventListener('change', function () {
        var files = Array.prototype.slice.call(fi.files || []);
        if (!files.length) return;
        pick.textContent = 'جاري الرفع...';
        Promise.all(files.map(upload)).then(function (urls) {
          urls.forEach(function (u) { imgs.push(u); });
          paintImgs();
        }).catch(function (e) {
          alert('تعذر رفع الصور: ' + e.message); paintImgs();
        });
      });
      pick.appendChild(fi);
      imgHost.appendChild(pick);
    }
    paintImgs();
    panel.appendChild(field('صور المنتج (يمكن رفع أكثر من صورة — الأولى هي الرئيسية)', imgHost));

    /* ---- band membership: one product, many bands ---- */
    var bandHost = h('div', 'flex flex-col gap-2 max-h-40 overflow-y-auto');
    bands.forEach(function (b) {
      var row = h('label', 'flex items-center gap-3 cursor-pointer');
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'form-checkbox h-4 w-4 text-primary border-outline rounded';
      cb.checked = linked.indexOf(b.id) !== -1;
      cb.setAttribute('data-band', b.id);
      row.appendChild(cb);
      row.appendChild(h('span', 'font-body-md text-[14px]',
        b.title + ' — ' + (PAGES.filter(function (x) { return x[0] === b.page; })[0] || ['', b.page])[1]));
      bandHost.appendChild(row);
    });
    if (!bands.length) {
      bandHost.appendChild(h('p', 'font-body-md text-[13px] text-on-surface-variant',
        'لا توجد أشرطة بعد. أنشئ شريطاً من قسم إدارة الكاروسيل.'));
    }
    panel.appendChild(field('الأشرطة التي يظهر فيها هذا المنتج (يمكن اختيار أكثر من شريط)', bandHost));

    /* ---- actions ---- */
    var err = h('p', 'font-body-md text-[13px]', '');
    err.style.color = '#ba1a1a';
    panel.appendChild(err);
    var acts = h('div', 'flex gap-4 justify-end');
    var cancel = h('button', C.btnGhost, 'إلغاء');
    cancel.type = 'button';
    cancel.addEventListener('click', close);
    var save = h('button', C.btn, 'حفظ');
    save.type = 'button';
    save.addEventListener('click', function () {
      var base = parseFloat(fPrice.value);
      if (!fName.value.trim()) { err.textContent = 'الاسم مطلوب'; return; }
      if (isNaN(base) || base <= 0) { err.textContent = 'السعر الأصلي مطلوب'; return; }
      var sale = fSale.value.trim() === '' ? null : parseFloat(fSale.value);
      if (sale !== null && (isNaN(sale) || sale <= 0 || sale >= base)) {
        err.textContent = 'سعر التخفيض يجب أن يكون أكبر من صفر وأقل من السعر الأصلي';
        return;
      }
      var body = {
        name: fName.value.trim(),
        description: fDesc.value.trim(),
        price: base,
        sale_price: sale,
        gender: fGender.value,
        category: fCat.value,
        stock: parseInt(fStock.value, 10) || 0,
        colors: draft.colors,
        sizes: draft.sizes,
        updated_at: new Date().toISOString()
      };
      save.disabled = true; err.textContent = '';
      var req = isNew
        ? BP.api('bp_products', { method: 'POST', body: body,
                                  headers: { Prefer: 'return=representation' } })
        : BP.api('bp_products?id=eq.' + p.id, { method: 'PATCH', body: body,
                                  headers: { Prefer: 'return=representation' } });

      req.then(function (rows) {
        var id = (rows && rows[0] && rows[0].id) || (p && p.id);
        // Images: replace the set so order is exactly what the owner sees.
        return BP.api('bp_product_images?product_id=eq.' + id, { method: 'DELETE' })
          .then(function () {
            if (!imgs.length) return null;
            return BP.api('bp_product_images', {
              method: 'POST',
              body: imgs.map(function (u, i) {
                return { product_id: id, url: u, position: i };
              })
            });
          })
          .then(function () {
            // Band membership
            var checked = [];
            bandHost.querySelectorAll('input[data-band]').forEach(function (cb) {
              if (cb.checked) checked.push(cb.getAttribute('data-band'));
            });
            return BP.api('bp_band_products?product_id=eq.' + id, { method: 'DELETE' })
              .then(function () {
                if (!checked.length) return null;
                return BP.api('bp_band_products', {
                  method: 'POST',
                  body: checked.map(function (b, i) {
                    return { band_id: b, product_id: id, position: i };
                  })
                });
              });
          });
      }).then(function () {
        close();
        return refresh();
      }).then(renderProducts)
        .catch(function (e) {
          console.error(e);
          err.textContent = 'تعذر الحفظ: ' + e.message;
          save.disabled = false;
        });
    });
    acts.appendChild(cancel);
    acts.appendChild(save);
    panel.appendChild(acts);
    host.appendChild(panel);
    updatePct();
  }

  function close() {
    var host = el('bp-editor');
    host.classList.add('hidden');
    host.innerHTML = '';
  }

  /* ================================================================== *
   * Orders
   * ================================================================== */
  function renderOrders() {
    var host = el('bp-orders-view');
    host.innerHTML = '';
    var wrap = h('div', 'overflow-x-auto');
    var table = h('table', 'w-full text-right font-body-md text-body-md');
    var thead = h('thead', C.thead);
    var htr = document.createElement('tr');
    ['رقم الطلب', 'المنتج', 'الخيارات', 'العميل', 'الهاتف', 'الولاية / البلدية',
     'التوصيل', 'المجموع', 'الحالة'].forEach(function (t) {
      htr.appendChild(h('th', C.th, t));
    });
    thead.appendChild(htr);
    table.appendChild(thead);
    var tbody = document.createElement('tbody');

    BP.api('bp_orders?select=*,bp_wilayas(name_ar)&order=created_at.desc,id.asc')
      .then(function (rows) {
        orders = rows || [];
        tbody.innerHTML = '';
        if (!orders.length) {
          var e = document.createElement('tr');
          var td = h('td', C.td + ' text-on-surface-variant', 'لا توجد طلبات بعد');
          td.colSpan = 9; e.appendChild(td); tbody.appendChild(e);
        }
        orders.forEach(function (o) {
          var tr = h('tr', C.tr);
          tr.appendChild(h('td', C.td + ' font-bold', '#' + o.order_no));
          tr.appendChild(h('td', C.td, o.product_name));
          var opts = [];
          if (o.size) opts.push('المقاس ' + o.size);
          var optTd = h('td', C.td, '');
          if (o.color) {
            var dot = h('span', 'inline-block w-4 h-4 rounded-full align-middle ' +
                                'border border-outline-variant/50 ml-2');
            dot.style.backgroundColor = o.color;
            optTd.appendChild(dot);
          }
          optTd.appendChild(document.createTextNode(opts.join(' / ')));
          tr.appendChild(optTd);
          tr.appendChild(h('td', C.td, (o.customer_name || '') + ' ' + (o.customer_last || '')));
          var ph = h('td', C.td, o.phone); ph.setAttribute('dir', 'ltr');
          tr.appendChild(ph);
          tr.appendChild(h('td', C.td,
            ((o.bp_wilayas && o.bp_wilayas.name_ar) || o.wilaya_code) +
            (o.commune ? ' / ' + o.commune : '')));
          tr.appendChild(h('td', C.td,
            (o.delivery_type === 'home' ? 'المنزل' : 'المكتب') + ' — ' + fmt(o.delivery_fee)));
          tr.appendChild(h('td', C.td + ' font-bold', fmt(o.total)));

          var stTd = h('td', C.td, '');
          var sel = document.createElement('select');
          sel.className = C.input;
          STATUSES.forEach(function (s) {
            var op = document.createElement('option');
            op.value = s[0]; op.textContent = s[1];
            if (s[0] === o.status) op.selected = true;
            sel.appendChild(op);
          });
          sel.addEventListener('change', function () {
            sel.disabled = true;
            BP.api('bp_orders?id=eq.' + o.id, {
              method: 'PATCH', body: { status: sel.value }
            }).then(function () { sel.disabled = false; })
              .catch(function (e) {
                alert('تعذر تحديث الحالة: ' + e.message);
                sel.value = o.status; sel.disabled = false;
              });
          });
          stTd.appendChild(sel);
          tr.appendChild(stTd);
          tbody.appendChild(tr);
        });
      }).catch(function (e) {
        tbody.innerHTML = '';
        var tr = document.createElement('tr');
        var td = h('td', C.td, 'تعذر تحميل الطلبات: ' + e.message);
        td.colSpan = 9; tr.appendChild(td); tbody.appendChild(tr);
      });

    table.appendChild(tbody);
    wrap.appendChild(table);
    host.appendChild(wrap);
  }

  /* ================================================================== *
   * Bands
   * ================================================================== */
  function renderBands() {
    var host = el('bp-bands-view');
    host.innerHTML = '';
    PAGES.forEach(function (pg) {
      var mine = bands.filter(function (b) { return b.page === pg[0]; });
      var card = h('div', C.card + ' p-6 space-y-4');
      card.appendChild(h('h3', 'font-headline-md text-headline-md text-primary', pg[1]));
      if (!mine.length) {
        card.appendChild(h('p', 'font-body-md text-[14px] text-on-surface-variant',
          'لا توجد أشرطة في هذه الصفحة.'));
      }
      mine.forEach(function (b) {
        var row = h('div', 'flex items-center justify-between gap-4 border-b ' +
                           'border-outline-variant/10 py-3');
        var left = h('div', 'flex items-center gap-3');
        left.appendChild(h('span', C.chip, 'ترتيب ' + b.position));
        left.appendChild(h('span', 'font-body-md font-semibold', b.title));
        var n = (b.bp_band_products || []).length;
        left.appendChild(h('span', C.chipOutline, n + ' منتج' +
          (b.product_limit ? ' / يُعرض ' + b.product_limit : ' / تُعرض كلها')));
        if (!b.is_active) left.appendChild(h('span', C.chipOutline, 'غير مفعّل'));
        row.appendChild(left);
        var acts = h('div', 'flex gap-3 text-on-surface-variant');
        var ed = h('button', 'hover:text-primary transition-colors', '');
        ed.innerHTML = '<span class="material-symbols-outlined text-[20px]">edit</span>';
        ed.addEventListener('click', function () { editBand(b); });
        var dl = h('button', 'hover:text-error transition-colors', '');
        dl.innerHTML = '<span class="material-symbols-outlined text-[20px]">delete</span>';
        dl.addEventListener('click', function () {
          if (!confirm('حذف الشريط "' + b.title + '"؟ (لن تُحذف المنتجات)')) return;
          BP.api('bp_bands?id=eq.' + b.id, { method: 'DELETE' })
            .then(refresh).then(renderBands)
            .catch(function (e) { alert('تعذر الحذف: ' + e.message); });
        });
        acts.appendChild(ed); acts.appendChild(dl);
        row.appendChild(acts);
        card.appendChild(row);
      });
      host.appendChild(card);
    });
  }

  function editBand(b) {
    var isNew = !b;
    var draft = b ? JSON.parse(JSON.stringify(b)) : {
      title: '', page: 'home', position: 0, product_limit: null, is_active: true
    };
    var chosen = b ? (b.bp_band_products || []).map(function (x) { return x.product_id; }) : [];

    var host = el('bp-editor');
    host.innerHTML = '';
    host.classList.remove('hidden');
    var panel = h('div', C.card + ' max-w-3xl mx-auto p-8 space-y-6');
    panel.appendChild(h('h3', 'font-display-lg text-headline-md text-primary',
      isNew ? 'شريط جديد' : 'تعديل الشريط'));

    function field(label, node, hint) {
      var w = h('div', '');
      w.appendChild(h('label', C.label, label));
      w.appendChild(node);
      if (hint) w.appendChild(h('p', 'font-body-md text-[12px] text-on-surface-variant mt-1', hint));
      return w;
    }
    var fTitle = document.createElement('input');
    fTitle.className = C.input; fTitle.value = draft.title;
    var fPage = document.createElement('select');
    fPage.className = C.input;
    PAGES.forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0]; op.textContent = o[1];
      if (o[0] === draft.page) op.selected = true;
      fPage.appendChild(op);
    });
    var fPos = document.createElement('input');
    fPos.className = C.input; fPos.type = 'number'; fPos.value = draft.position;
    var fLimit = document.createElement('input');
    fLimit.className = C.input; fLimit.type = 'number';
    fLimit.value = draft.product_limit === null ? '' : draft.product_limit;
    var fActive = document.createElement('input');
    fActive.type = 'checkbox';
    fActive.className = 'form-checkbox h-4 w-4 text-primary border-outline rounded';
    fActive.checked = draft.is_active !== false;

    var grid = h('div', 'grid grid-cols-1 md:grid-cols-2 gap-gutter');
    grid.appendChild(field('عنوان الشريط', fTitle, 'أي نص وبأي لغة'));
    grid.appendChild(field('الصفحة', fPage));
    grid.appendChild(field('الترتيب في الصفحة', fPos, 'الأصغر يظهر أولاً'));
    grid.appendChild(field('عدد المنتجات المعروضة', fLimit, 'اتركه فارغاً لعرض كل المنتجات المختارة'));
    panel.appendChild(grid);
    var actWrap = h('label', 'flex items-center gap-3 cursor-pointer');
    actWrap.appendChild(fActive);
    actWrap.appendChild(h('span', 'font-body-md text-[14px]', 'الشريط مفعّل ويظهر في الموقع'));
    panel.appendChild(actWrap);

    var pick = h('div', 'flex flex-col gap-2 max-h-64 overflow-y-auto border ' +
                        'border-outline-variant/30 rounded-DEFAULT p-3');
    if (!products.length) {
      pick.appendChild(h('p', 'font-body-md text-[13px] text-on-surface-variant',
        'لا توجد منتجات بعد.'));
    }
    products.forEach(function (p) {
      var row = h('label', 'flex items-center gap-3 cursor-pointer');
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'form-checkbox h-4 w-4 text-primary border-outline rounded';
      cb.checked = chosen.indexOf(p.id) !== -1;
      cb.setAttribute('data-p', p.id);
      row.appendChild(cb);
      var thumb = document.createElement('img');
      thumb.className = 'w-8 h-8 object-cover bg-surface-container rounded-DEFAULT';
      var src = BP.primaryImage(p);
      if (src) thumb.src = src; else thumb.style.visibility = 'hidden';
      row.appendChild(thumb);
      row.appendChild(h('span', 'font-body-md text-[14px]', p.name + ' — ' + fmt(BP.effectivePrice(p))));
      pick.appendChild(row);
    });
    panel.appendChild(field('المنتجات في هذا الشريط (يمكن اختيار نفس المنتج في عدة أشرطة)', pick));

    var err = h('p', 'font-body-md text-[13px]', ''); err.style.color = '#ba1a1a';
    panel.appendChild(err);
    var acts = h('div', 'flex gap-4 justify-end');
    var cancel = h('button', C.btnGhost, 'إلغاء');
    cancel.type = 'button'; cancel.addEventListener('click', close);
    var save = h('button', C.btn, 'حفظ');
    save.type = 'button';
    save.addEventListener('click', function () {
      if (!fTitle.value.trim()) { err.textContent = 'العنوان مطلوب'; return; }
      var lim = fLimit.value.trim() === '' ? null : parseInt(fLimit.value, 10);
      if (lim !== null && (isNaN(lim) || lim <= 0)) {
        err.textContent = 'عدد المنتجات يجب أن يكون أكبر من صفر أو فارغاً'; return;
      }
      var body = {
        title: fTitle.value.trim(), page: fPage.value,
        position: parseInt(fPos.value, 10) || 0,
        product_limit: lim, is_active: fActive.checked
      };
      save.disabled = true;
      var req = isNew
        ? BP.api('bp_bands', { method: 'POST', body: body,
                               headers: { Prefer: 'return=representation' } })
        : BP.api('bp_bands?id=eq.' + b.id, { method: 'PATCH', body: body,
                               headers: { Prefer: 'return=representation' } });
      req.then(function (rows) {
        var id = (rows && rows[0] && rows[0].id) || (b && b.id);
        var picked = [];
        pick.querySelectorAll('input[data-p]').forEach(function (cb) {
          if (cb.checked) picked.push(cb.getAttribute('data-p'));
        });
        return BP.api('bp_band_products?band_id=eq.' + id, { method: 'DELETE' })
          .then(function () {
            if (!picked.length) return null;
            return BP.api('bp_band_products', {
              method: 'POST',
              body: picked.map(function (pid, i) {
                return { band_id: id, product_id: pid, position: i };
              })
            });
          });
      }).then(function () { close(); return refresh(); })
        .then(renderBands)
        .catch(function (e) {
          err.textContent = 'تعذر الحفظ: ' + e.message; save.disabled = false;
        });
    });
    acts.appendChild(cancel); acts.appendChild(save);
    panel.appendChild(acts);
    host.appendChild(panel);
  }

  /* ================================================================== *
   * Boot
   * ================================================================== */
  document.addEventListener('DOMContentLoaded', function () {
    if (!BPAuth.requireOwner('login.html')) return;

    rowTpl = document.querySelector('[data-bp="row"]');
    var body = el('bp-tbody');
    if (body) body.innerHTML = '';

    document.querySelectorAll('[data-bp-view]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        show(a.getAttribute('data-bp-view'));
        // move the active styling to the clicked tab
        document.querySelectorAll('[data-bp-view]').forEach(function (x) {
          x.className = x === a
            ? 'flex items-center gap-3 p-3 bg-primary-fixed text-on-primary-fixed rounded-lg ' +
              'font-bold hover:bg-surface-container-highest transition-all translate-x-1'
            : 'flex items-center gap-3 p-3 text-on-surface-variant hover:bg-surface-container-high ' +
              'rounded-lg hover:bg-surface-container-highest transition-all';
        });
      });
    });

    var add = el('bp-add');
    if (add) add.addEventListener('click', function () {
      if (view === 'bands') editBand(null); else editProduct(null);
    });

    // Close the editor by clicking the backdrop.
    el('bp-editor').addEventListener('click', function (e) {
      if (e.target === el('bp-editor')) close();
    });

    refresh().then(function () { show('products'); }).catch(function (e) {
      console.error(e);
      alert('تعذر تحميل البيانات: ' + e.message);
    });
  });
})();
