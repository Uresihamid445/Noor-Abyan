/* Noor Abyan storefront.
   Two data modes:
   - Live: when config.js holds real Supabase keys. Products, photos and store details live in the database.
   - Preview: when it does not. Everything is saved in this browser only, so the owner panel can be tried safely. */
(function () {
  'use strict';

  var C = {
    url: window.SUPABASE_URL || '',
    key: window.SUPABASE_ANON_KEY || '',
    wa: window.WHATSAPP_NUMBER || '',
    address: window.BUSINESS_ADDRESS || '',
    phone: window.BUSINESS_PHONE || '',
    email: window.BUSINESS_EMAIL || ''
  };
  var LIVE = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(C.url) && !/your/i.test(C.url + C.key) && C.key.length > 40;
  var SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.39.7/dist/umd/supabase.min.js';
  var DEFAULT_TAGLINE = 'Noor means light in Arabic.';

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) { return 'KES ' + Number(n || 0).toLocaleString('en-KE'); }
  function safeImg(u) { u = String(u || ''); return /^(https:\/\/|data:image\/)/i.test(u) ? u : ''; }
  function digits(s) { return String(s || '').replace(/\D/g, ''); }
  var toastTimer;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }
  function setMsg(id, text, ok) { var el = $(id); el.textContent = text || ''; el.className = 'notice' + (ok ? ' ok' : ''); }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (window.supabase) return res();
      var s = document.createElement('script'); s.src = src; s.onload = res;
      s.onerror = function () { rej(new Error('Could not load the database library')); };
      document.head.appendChild(s);
    });
  }
  function compress(file, max) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var s = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? res(b) : rej(new Error('Could not read the photo')); }, 'image/jpeg', 0.82);
      };
      im.onerror = function () { rej(new Error('That file is not a photo')); };
      im.src = url;
    });
  }

  /* ---------- data: preview mode (browser only) ---------- */
  function demoStore() {
    var KEY = 'noor-demo-v1', mem = { products: [], settings: {}, next: 1 };
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var p = JSON.parse(raw); if (p && Array.isArray(p.products)) mem = p; }
    } catch (e) { /* storage blocked: keep in memory */ }
    function persist() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* ignore */ } }
    return {
      list: function () { return Promise.resolve(mem.products.slice().sort(function (a, b) { return b.id - a.id; })); },
      save: function (p) {
        p = Object.assign({}, p);
        if (p.id) {
          mem.products = mem.products.map(function (x) { return String(x.id) === String(p.id) ? Object.assign({}, x, p) : x; });
        } else { p.id = mem.next++; p.created_at = new Date().toISOString(); mem.products.push(p); }
        persist(); return Promise.resolve(p);
      },
      remove: function (id) {
        mem.products = mem.products.filter(function (x) { return String(x.id) !== String(id); });
        persist(); return Promise.resolve();
      },
      settings: function () { return Promise.resolve(Object.assign({}, mem.settings)); },
      saveSettings: function (s) { mem.settings = Object.assign(mem.settings, s); persist(); return Promise.resolve(); },
      upload: function (blob) {
        return new Promise(function (res, rej) {
          var r = new FileReader(); r.onload = function () { res(r.result); };
          r.onerror = function () { rej(new Error('Could not read the photo')); }; r.readAsDataURL(blob);
        });
      },
      session: function () { return Promise.resolve({ preview: true }); }
    };
  }

  /* ---------- data: live mode (Supabase) ---------- */
  function liveStore() {
    var sb = null;
    function client() {
      if (sb) return Promise.resolve(sb);
      return loadScript(SUPABASE_JS).then(function () { sb = window.supabase.createClient(C.url, C.key); return sb; });
    }
    function must(r) { if (r.error) throw new Error(r.error.message || 'Request failed'); return r.data; }
    return {
      client: client,
      list: function () {
        return client().then(function (c) { return c.from('products').select('*').order('created_at', { ascending: false }); }).then(must);
      },
      save: function (p) {
        var id = p.id, row = Object.assign({}, p); delete row.id; delete row.created_at;
        return client().then(function (c) {
          return id ? c.from('products').update(row).eq('id', id).select().single()
                    : c.from('products').insert(row).select().single();
        }).then(must);
      },
      remove: function (id) {
        return client().then(function (c) { return c.from('products').delete().eq('id', id); }).then(must);
      },
      settings: function () {
        return client().then(function (c) { return c.from('settings').select('key,value'); }).then(must).then(function (rows) {
          var o = {}; (rows || []).forEach(function (r) { o[r.key] = r.value; }); return o;
        });
      },
      saveSettings: function (s) {
        var rows = Object.keys(s).map(function (k) { return { key: k, value: s[k] }; });
        return client().then(function (c) { return c.from('settings').upsert(rows); }).then(must);
      },
      upload: function (blob) {
        var name = 'p-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
        return client().then(function (c) {
          return c.storage.from('product-images').upload(name, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }).then(function (r) {
            if (r.error) throw new Error(r.error.message);
            return c.storage.from('product-images').getPublicUrl(name).data.publicUrl;
          });
        });
      },
      session: function () { return client().then(function (c) { return c.auth.getSession(); }).then(function (r) { return r.data.session; }); },
      signIn: function (email, pw) {
        return client().then(function (c) { return c.auth.signInWithPassword({ email: email, password: pw }); }).then(function (r) {
          if (r.error) throw new Error('Wrong email or password'); return r.data.session;
        });
      },
      signOut: function () { return client().then(function (c) { return c.auth.signOut(); }); }
    };
  }

  var store = LIVE ? liveStore() : demoStore();

  /* ---------- state ---------- */
  var state = { products: [], settings: {}, query: '', cart: loadCart(), editing: null, loaded: false, failed: false };

  function loadCart() {
    try {
      var r = JSON.parse(localStorage.getItem('noor-cart-v1') || '[]');
      return Array.isArray(r) ? r.filter(function (l) { return l && l.id != null && l.qty > 0; }) : [];
    } catch (e) { return []; }
  }
  function saveCart() { try { localStorage.setItem('noor-cart-v1', JSON.stringify(state.cart)); } catch (e) { /* ignore */ } }
  function find(id) { for (var i = 0; i < state.products.length; i++) { if (String(state.products[i].id) === String(id)) return state.products[i]; } return null; }
  function S(k) { var v = state.settings[k]; return v != null && String(v).trim() !== '' ? String(v).trim() : ''; }
  function waNumber() { var d = digits(S('whatsapp') || C.wa); return d.length >= 9 && d.length <= 15 ? d : ''; }

  /* ---------- shop rendering ---------- */
  function card(p) {
    var img = safeImg(p.image_url);
    var media = img ? '<img src="' + esc(img) + '" alt="' + esc(p.name) + '" loading="lazy">'
                    : '<div class="ph" aria-hidden="true"><img src="logo.png" alt=""></div>';
    var sub = [p.brand, p.concentration, p.size_ml ? p.size_ml + ' ml' : ''].filter(Boolean).join(' · ');
    var notes = [p.notes_top, p.notes_heart, p.notes_base].filter(Boolean).join(' · ');
    return '<article class="card">' +
      '<button class="media" type="button" data-open="' + esc(p.id) + '" aria-label="View ' + esc(p.name) + '">' + media + '</button>' +
      '<h3>' + esc(p.name) + '</h3>' +
      (sub ? '<span class="meta">' + esc(sub) + '</span>' : '') +
      (notes ? '<span class="meta">' + esc(notes) + '</span>' : '') +
      '<div class="row"><span class="price">' + money(p.price) + '</span>' +
      (p.in_stock ? '<button class="btn-gold btn-small" type="button" data-add="' + esc(p.id) + '">Add to cart</button>'
                  : '<span class="tag out">Sold out</span>') +
      '</div></article>';
  }

  function emptyState(title, text, action) {
    return '<div class="empty" style="grid-column:1/-1"><div class="arch-mini" aria-hidden="true"><img src="logo.png" alt=""></div>' +
      '<h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>' + (action || '') + '</div>';
  }

  function renderGrid() {
    var g = $('grid');
    if (!state.loaded) { g.innerHTML = emptyState('Loading the collection', 'One moment.'); return; }
    if (state.failed) { g.innerHTML = emptyState('The collection did not load', 'Please refresh the page. If it keeps happening, message us on WhatsApp.'); return; }
    if (!state.products.length) {
      g.innerHTML = LIVE
        ? emptyState('New perfumes are on their way', 'Please check back soon.')
        : emptyState('No perfumes yet', 'This is where each perfume will appear. Open the owner panel to add the first one.',
            '<a class="btn-gold" href="#owner">Open the owner panel</a>');
      return;
    }
    var q = state.query.trim().toLowerCase();
    var list = !q ? state.products : state.products.filter(function (p) {
      return [p.name, p.brand, p.concentration, p.description, p.notes_top, p.notes_heart, p.notes_base].join(' ').toLowerCase().indexOf(q) > -1;
    });
    g.innerHTML = list.length ? list.map(card).join('') : emptyState('Nothing matches your search', 'Try a different name or a note such as rose or oud.');
  }

  function renderTexts() {
    $('tagline').textContent = S('tagline') || DEFAULT_TAGLINE;
    var story = S('story'), sec = $('story'), box = $('storyText');
    if (story) { sec.hidden = false; box.textContent = story; box.className = 'story-text'; }
    else if (!LIVE) { sec.hidden = false; box.className = 'story-text placeholder'; box.textContent = 'Your brand story appears here. Write it in the owner panel under Store details.'; }
    else { sec.hidden = true; }

    var bits = [], a = S('address') || C.address, ph = S('phone') || C.phone, em = S('email') || C.email;
    if (a) bits.push('<p>' + esc(a) + '</p>');
    if (ph) bits.push('<p>' + esc(ph) + '</p>');
    if (em) bits.push('<p>' + esc(em) + '</p>');
    $('footInfo').innerHTML = bits.length ? bits.join('') : (LIVE ? '' : '<p>Address, phone and email appear here once added in the owner panel.</p>');
  }

  /* ---------- cart ---------- */
  function cartItems() {
    return state.cart.map(function (l) { var p = find(l.id); return p ? { p: p, qty: l.qty } : null; }).filter(Boolean);
  }
  function renderCart() {
    var items = cartItems(), total = 0, count = 0;
    items.forEach(function (i) { total += i.p.price * i.qty; count += i.qty; });
    $('cartCount').textContent = count;
    $('cartTotal').textContent = money(total);
    $('cartLines').innerHTML = items.length ? items.map(function (i) {
      return '<div class="line"><div class="t"><strong>' + esc(i.p.name) + '</strong>' +
        '<span class="meta" style="color:var(--muted);font-size:.85rem">' + money(i.p.price) + (i.p.size_ml ? ' · ' + i.p.size_ml + ' ml' : '') + '</span>' +
        '<div class="qty"><button type="button" data-dec="' + esc(i.p.id) + '" aria-label="Fewer">−</button><span>' + i.qty +
        '</span><button type="button" data-inc="' + esc(i.p.id) + '" aria-label="More">+</button></div></div>' +
        '<div style="text-align:right"><div>' + money(i.p.price * i.qty) + '</div>' +
        '<button class="btn-ghost btn-small" type="button" data-del="' + esc(i.p.id) + '" style="margin-top:8px">Remove</button></div></div>';
    }).join('') : '<p style="color:var(--muted)">Your cart is empty.</p>';
    $('coBtn').disabled = !items.length;
  }
  function addToCart(id) {
    var l = null; state.cart.forEach(function (x) { if (String(x.id) === String(id)) l = x; });
    if (l) l.qty++; else state.cart.push({ id: id, qty: 1 });
    saveCart(); renderCart(); toast('Added to your cart');
  }
  function changeQty(id, d) {
    state.cart = state.cart.map(function (x) { return String(x.id) === String(id) ? { id: x.id, qty: x.qty + d } : x; }).filter(function (x) { return x.qty > 0; });
    saveCart(); renderCart();
  }
  function removeLine(id) { state.cart = state.cart.filter(function (x) { return String(x.id) !== String(id); }); saveCart(); renderCart(); }

  function openCart() { $('overlay').hidden = false; $('cart').hidden = false; setMsg('coMsg', ''); $('waLink').hidden = true; $('cartClose').focus(); }
  function closeAll() { $('overlay').hidden = true; $('cart').hidden = true; $('modal').hidden = true; }

  $('checkout').addEventListener('submit', function (e) {
    e.preventDefault(); setMsg('coMsg', ''); $('waLink').hidden = true;
    var items = cartItems();
    if (!items.length) return setMsg('coMsg', 'Your cart is empty.');
    var num = waNumber();
    if (!num) return setMsg('coMsg', LIVE ? 'Ordering is not available yet. Please try again soon.' : 'To test ordering, add a WhatsApp number in the owner panel under Store details.');
    var total = 0;
    var lines = items.map(function (i) { total += i.p.price * i.qty; return '- ' + i.p.name + (i.p.size_ml ? ' ' + i.p.size_ml + 'ml' : '') + ' x' + i.qty + ' = ' + money(i.p.price * i.qty); });
    var text = ['New order from the Noor Abyan website', '', lines.join('\n'), '', 'Total: ' + money(total), '',
      'Name: ' + $('co-name').value.trim(), 'Phone: ' + $('co-phone').value.trim(), 'Delivery: ' + $('co-loc').value.trim()];
    var note = $('co-note').value.trim(); if (note) text.push('Note: ' + note);
    var url = 'https://wa.me/' + num + '?text=' + encodeURIComponent(text.join('\n'));
    var w = null; try { w = window.open(url, '_blank'); if (w) w.opener = null; } catch (err) { w = null; }
    if (w) { setMsg('coMsg', 'WhatsApp is open. Press send there to place your order.', true); }
    else { var a = $('waLink'); a.href = url; a.hidden = false; setMsg('coMsg', 'Tap Open WhatsApp to send your order.', true); }
  });

  /* ---------- product detail ---------- */
  function openDetail(id) {
    var p = find(id); if (!p) return;
    var img = safeImg(p.image_url);
    var media = img ? '<img src="' + esc(img) + '" alt="' + esc(p.name) + '">' : '<div class="ph" aria-hidden="true"><img src="logo.png" alt=""></div>';
    var rows = [['Brand', p.brand], ['Type', p.concentration], ['Size', p.size_ml ? p.size_ml + ' ml' : ''],
      ['Top notes', p.notes_top], ['Heart notes', p.notes_heart], ['Base notes', p.notes_base], ['Availability', p.in_stock ? 'In stock' : 'Sold out']]
      .filter(function (r) { return r[1]; })
      .map(function (r) { return '<tr><th scope="row">' + r[0] + '</th><td>' + esc(r[1]) + '</td></tr>'; }).join('');
    $('sheet').innerHTML = '<button class="x" type="button" id="sheetClose" aria-label="Close">✕</button>' +
      '<div class="media">' + media + '</div><div>' +
      '<h2>' + esc(p.name) + '</h2><div class="price">' + money(p.price) + '</div>' +
      (p.description ? '<p class="desc">' + esc(p.description) + '</p>' : '') +
      '<table class="spec"><tbody>' + rows + '</tbody></table>' +
      (p.in_stock ? '<button class="btn-gold" type="button" data-add="' + esc(p.id) + '" data-close="1">Add to cart</button>' : '<span class="tag out">Sold out</span>') +
      '</div>';
    $('overlay').hidden = true; $('modal').hidden = false; $('sheetClose').focus();
  }

  /* ---------- shop events ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-open],[data-add],[data-inc],[data-dec],[data-del]') : null;
    if (t) {
      if (t.hasAttribute('data-open')) openDetail(t.getAttribute('data-open'));
      else if (t.hasAttribute('data-add')) { addToCart(t.getAttribute('data-add')); if (t.getAttribute('data-close')) closeAll(); }
      else if (t.hasAttribute('data-inc')) changeQty(t.getAttribute('data-inc'), 1);
      else if (t.hasAttribute('data-dec')) changeQty(t.getAttribute('data-dec'), -1);
      else if (t.hasAttribute('data-del')) removeLine(t.getAttribute('data-del'));
      return;
    }
    if (e.target === $('modal') || e.target.id === 'sheetClose') closeAll();
  });
  $('cartBtn').addEventListener('click', openCart);
  $('cartClose').addEventListener('click', closeAll);
  $('overlay').addEventListener('click', closeAll);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeAll(); });
  $('search').addEventListener('input', function (e) { state.query = e.target.value; renderGrid(); });

  /* ---------- owner panel ---------- */
  function showOwnerPanel(ok) {
    $('ownerLogin').hidden = ok || !LIVE;
    $('ownerPanel').hidden = !ok;
    $('signOut').hidden = !(LIVE && ok);
    $('demoNote').hidden = LIVE;
    if (ok) { renderOwnerList(); fillSettings(); }
  }
  function ownerInit() {
    if (!LIVE) return showOwnerPanel(true);
    store.session().then(function (s) { showOwnerPanel(!!s); }).catch(function () { showOwnerPanel(false); });
  }

  $('loginForm').addEventListener('submit', function (e) {
    e.preventDefault(); setMsg('loginMsg', '');
    store.signIn($('loginEmail').value.trim(), $('loginPassword').value)
      .then(function () { $('loginPassword').value = ''; showOwnerPanel(true); })
      .catch(function (err) { setMsg('loginMsg', err.message); });
  });
  $('signOut').addEventListener('click', function () { store.signOut().then(function () { showOwnerPanel(false); }); });

  function selectTab(name) {
    var prod = name === 'products';
    $('paneProducts').hidden = !prod; $('paneStore').hidden = prod;
    $('tabProducts').setAttribute('aria-selected', prod); $('tabStore').setAttribute('aria-selected', !prod);
  }
  $('tabProducts').addEventListener('click', function () { selectTab('products'); });
  $('tabStore').addEventListener('click', function () { selectTab('store'); });

  function reload() {
    return store.list().then(function (rows) { state.products = rows; state.loaded = true; state.failed = false; renderGrid(); renderCart(); renderOwnerList(); });
  }

  function resetForm() {
    state.editing = null; $('pform').reset(); $('pf-id').value = '';
    $('pf-thumb').hidden = true; $('pf-thumb').removeAttribute('src');
    $('pformTitle').textContent = 'Add a perfume'; $('pfCancel').hidden = true; $('pf-stock').checked = true; setMsg('pfMsg', '');
  }
  function editProduct(id) {
    var p = find(id); if (!p) return;
    state.editing = p; $('pf-id').value = p.id;
    $('pf-name').value = p.name || ''; $('pf-brand').value = p.brand || ''; $('pf-conc').value = p.concentration || '';
    $('pf-size').value = p.size_ml || ''; $('pf-price').value = p.price; $('pf-desc').value = p.description || '';
    $('pf-top').value = p.notes_top || ''; $('pf-heart').value = p.notes_heart || ''; $('pf-base').value = p.notes_base || '';
    $('pf-stock').checked = !!p.in_stock; $('pf-photo').value = '';
    var img = safeImg(p.image_url); if (img) { $('pf-thumb').src = img; $('pf-thumb').hidden = false; } else { $('pf-thumb').hidden = true; }
    $('pformTitle').textContent = 'Edit ' + p.name; $('pfCancel').hidden = false; setMsg('pfMsg', '');
    $('pform').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('pfCancel').addEventListener('click', resetForm);
  $('pf-photo').addEventListener('change', function () {
    var f = this.files && this.files[0];
    if (f) { $('pf-thumb').src = URL.createObjectURL(f); $('pf-thumb').hidden = false; }
  });

  $('pform').addEventListener('submit', function (e) {
    e.preventDefault(); setMsg('pfMsg', '');
    var name = $('pf-name').value.trim(), price = parseInt($('pf-price').value, 10);
    if (!name) return setMsg('pfMsg', 'Enter the perfume name.');
    if (isNaN(price) || price < 0) return setMsg('pfMsg', 'Enter the price in shillings.');
    var btn = $('pfSave'); btn.disabled = true; btn.textContent = 'Saving…';
    var file = $('pf-photo').files && $('pf-photo').files[0];
    var photo = file ? compress(file, 900).then(function (b) { return store.upload(b); }) : Promise.resolve(state.editing ? state.editing.image_url : null);
    photo.then(function (imageUrl) {
      var row = {
        name: name, brand: $('pf-brand').value.trim() || null, concentration: $('pf-conc').value || null,
        size_ml: $('pf-size').value ? parseInt($('pf-size').value, 10) : null, price: price,
        description: $('pf-desc').value.trim() || null, notes_top: $('pf-top').value.trim() || null,
        notes_heart: $('pf-heart').value.trim() || null, notes_base: $('pf-base').value.trim() || null,
        image_url: imageUrl || null, in_stock: $('pf-stock').checked
      };
      if (state.editing) row.id = state.editing.id;
      return store.save(row);
    }).then(function () { return reload(); }).then(function () {
      var was = !!state.editing; resetForm(); toast(was ? 'Changes saved' : 'Perfume added');
    }).catch(function (err) { setMsg('pfMsg', err.message || 'Could not save. Try again.'); })
      .then(function () { btn.disabled = false; btn.textContent = 'Save perfume'; });
  });

  function renderOwnerList() {
    var box = $('olist'); if (!box) return;
    $('ocount').textContent = state.products.length ? '(' + state.products.length + ')' : '';
    if (!state.products.length) { box.innerHTML = '<p style="color:var(--muted);margin:0">No perfumes yet. Add the first one above.</p>'; return; }
    box.innerHTML = state.products.map(function (p) {
      var img = safeImg(p.image_url);
      return '<div class="orow" data-id="' + esc(p.id) + '">' +
        (img ? '<img class="thumb" src="' + esc(img) + '" alt="">' : '<div class="thumb"></div>') +
        '<div><strong>' + esc(p.name) + '</strong><span class="sub">' + esc([p.brand, p.concentration, p.size_ml ? p.size_ml + ' ml' : ''].filter(Boolean).join(' · ') || 'No details yet') + '</span></div>' +
        '<div class="ctl"><input type="number" min="0" inputmode="numeric" value="' + esc(p.price) + '" aria-label="Price in KES for ' + esc(p.name) + '">' +
        '<button class="btn-ghost btn-small" type="button" data-act="price">Save price</button>' +
        '<label class="switch"><input type="checkbox" data-act="stock"' + (p.in_stock ? ' checked' : '') + '> In stock</label>' +
        '<button class="btn-ghost btn-small" type="button" data-act="edit">Edit</button>' +
        '<button class="btn-ghost btn-small btn-danger" type="button" data-act="delete">Delete</button></div></div>';
    }).join('');
  }

  $('olist').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var row = b.closest('.orow'), id = row.getAttribute('data-id'), p = find(id), act = b.getAttribute('data-act');
    if (!p || act === 'stock') return;
    if (act === 'edit') return editProduct(id);
    if (act === 'price') {
      var v = parseInt(row.querySelector('input[type="number"]').value, 10);
      if (isNaN(v) || v < 0) return toast('Enter a valid price');
      store.save(Object.assign({}, p, { price: v })).then(reload).then(function () { toast('Price updated'); }).catch(function (err) { toast(err.message); });
    }
    if (act === 'delete') {
      if (b.getAttribute('data-armed')) {
        store.remove(id).then(reload).then(function () { toast('Perfume deleted'); }).catch(function (err) { toast(err.message); });
      } else {
        b.setAttribute('data-armed', '1'); b.textContent = 'Tap again to delete';
        setTimeout(function () { b.removeAttribute('data-armed'); b.textContent = 'Delete'; }, 3000);
      }
    }
  });
  $('olist').addEventListener('change', function (e) {
    var cb = e.target; if (cb.getAttribute('data-act') !== 'stock') return;
    var id = cb.closest('.orow').getAttribute('data-id'), p = find(id); if (!p) return;
    store.save(Object.assign({}, p, { in_stock: cb.checked })).then(reload).then(function () { toast(cb.checked ? 'Marked in stock' : 'Marked sold out'); }).catch(function (err) { toast(err.message); });
  });

  function fillSettings() {
    $('sf-tagline').value = S('tagline'); $('sf-story').value = S('story'); $('sf-wa').value = S('whatsapp') || C.wa;
    $('sf-phone').value = S('phone') || C.phone; $('sf-email').value = S('email') || C.email; $('sf-address').value = S('address') || C.address;
  }
  $('sform').addEventListener('submit', function (e) {
    e.preventDefault(); setMsg('sfMsg', '');
    var wa = digits($('sf-wa').value);
    if (wa && (wa.length < 9 || wa.length > 15)) return setMsg('sfMsg', 'Enter the WhatsApp number with the country code, for example 254712345678.');
    var next = { tagline: $('sf-tagline').value.trim(), story: $('sf-story').value.trim(), whatsapp: wa,
      phone: $('sf-phone').value.trim(), email: $('sf-email').value.trim(), address: $('sf-address').value.trim() };
    store.saveSettings(next).then(function () { state.settings = Object.assign(state.settings, next); renderTexts(); toast('Store details saved'); })
      .catch(function (err) { setMsg('sfMsg', err.message || 'Could not save. Try again.'); });
  });

  /* ---------- routing + start ---------- */
  function route() {
    // The owner panel opens at #owner, or at /admin (until the visitor goes back to the shop)
    var owner = location.hash === '#owner' || (location.hash === '' && /\/admin\/?$/.test(location.pathname));
    closeAll();
    $('shop').hidden = owner; $('owner').hidden = !owner; $('demoPill').hidden = LIVE || owner;
    if (owner) { window.scrollTo(0, 0); ownerInit(); }
    else {
      var t = location.hash.length > 1 ? document.getElementById(location.hash.slice(1)) : null;
      if (t) t.scrollIntoView(); else window.scrollTo(0, 0);
    }
  }
  window.addEventListener('hashchange', route);

  renderGrid(); renderTexts(); renderCart(); route();
  store.settings().catch(function () { return {}; }).then(function (s) { state.settings = s || {}; renderTexts(); if (!$('owner').hidden) fillSettings(); });
  store.list().then(function (rows) { state.products = rows; state.loaded = true; renderGrid(); renderCart(); renderOwnerList(); })
    .catch(function () { state.loaded = true; state.failed = true; renderGrid(); });
})();
