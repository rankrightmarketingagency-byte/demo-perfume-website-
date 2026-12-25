(() => {
  const totalFrames = 300;
  const canvas = document.getElementById('film-canvas');
  const context = canvas.getContext('2d');
  const film = document.querySelector('.film');
  const stage = document.querySelector('.film-sticky');
  const progressFill = document.querySelector('.film-progress span');
  const frameLabel = document.getElementById('frame-count');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const decodedFrames = new Map();
  const activeLoads = new Map();
  const pendingFrames = new Set();
  const concurrentLoads = 6;
  const cacheLimit = 30;
  let wantedFrame = 1;
  let easedFrame = 1;
  let drawnFrame = 0;
  let canvasWidth = 0;
  let canvasHeight = 0;
  let scrollQueued = false;
  let animationQueued = false;
  let previousTick = 0;

  const pathFor = (number) => `assets/frames/frame_${String(number).padStart(6, '0')}.jpg`;

  function sizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.round(rect.width * pixelRatio));
    const height = Math.max(1, Math.round(rect.height * pixelRatio));
    if (width === canvas.width && height === canvas.height) return;
    canvas.width = width;
    canvas.height = height;
    canvasWidth = width;
    canvasHeight = height;
    drawnFrame = 0;
    drawNearest(Math.round(easedFrame));
  }

  function paintFrame(image, number) {
    const sourceWidth = image.naturalWidth;
    const sourceHeight = image.naturalHeight;
    const cropWidth = sourceWidth * 0.76;
    const cropX = (sourceWidth - cropWidth) / 2;
    const scale = Math.min(canvasWidth / cropWidth, canvasHeight / sourceHeight);
    const width = cropWidth * scale;
    const height = sourceHeight * scale;
    const left = (canvasWidth - width) / 2;
    const top = (canvasHeight - height) / 2;
    context.fillStyle = '#0a0908';
    context.fillRect(0, 0, canvasWidth, canvasHeight);
    context.drawImage(image, cropX, 0, cropWidth, sourceHeight, left, top, width, height);
    drawnFrame = number;
  }

  function drawNearest(target) {
    if (!canvasWidth || !canvasHeight) return;
    let nearest = null;
    let distance = Infinity;
    for (const [number, image] of decodedFrames) {
      const delta = Math.abs(number - target);
      if (delta < distance) {
        nearest = [number, image];
        distance = delta;
      }
    }
    if (nearest && nearest[0] !== drawnFrame) paintFrame(nearest[1], nearest[0]);
  }

  function trimCache() {
    while (decodedFrames.size > cacheLimit) {
      const oldFrame = [...decodedFrames.keys()].find((number) => Math.abs(number - wantedFrame) > 12);
      if (oldFrame === undefined) break;
      decodedFrames.delete(oldFrame);
    }
  }

  function pumpLoads() {
    while (activeLoads.size < concurrentLoads && pendingFrames.size) {
      let next = null;
      for (const number of pendingFrames) {
        if (next === null || Math.abs(number - wantedFrame) < Math.abs(next - wantedFrame)) next = number;
      }
      pendingFrames.delete(next);
      if (decodedFrames.has(next) || activeLoads.has(next)) continue;
      const image = new Image();
      image.decoding = 'async';
      image.fetchPriority = Math.abs(next - wantedFrame) < 2 ? 'high' : 'auto';
      activeLoads.set(next, image);
      image.onload = async () => {
        try { if (image.decode) await image.decode(); } catch (_) { /* onload confirms the frame is usable */ }
        activeLoads.delete(next);
        decodedFrames.set(next, image);
        trimCache();
        drawNearest(Math.round(easedFrame));
        pumpLoads();
      };
      image.onerror = () => {
        activeLoads.delete(next);
        pumpLoads();
      };
      image.src = pathFor(next);
    }
  }

  function requestWindow(center) {
    const base = Math.max(1, Math.min(totalFrames, Math.round(center)));
    for (let offset = -8; offset <= 8; offset += 1) {
      const number = base + offset;
      if (number >= 1 && number <= totalFrames && !decodedFrames.has(number) && !activeLoads.has(number)) pendingFrames.add(number);
    }
    for (const number of pendingFrames) {
      if (Math.abs(number - base) > 12) pendingFrames.delete(number);
    }
    pumpLoads();
  }

  function animate(timestamp) {
    animationQueued = false;
    const elapsed = previousTick ? Math.min(48, timestamp - previousTick) : 16;
    previousTick = timestamp;
    const easing = 1 - Math.exp(-elapsed / 175);
    easedFrame += (wantedFrame - easedFrame) * easing;
    if (Math.abs(wantedFrame - easedFrame) < 0.14) easedFrame = wantedFrame;
    requestWindow(easedFrame);
    drawNearest(Math.round(easedFrame));
    frameLabel.textContent = `${String(Math.round(easedFrame)).padStart(3, '0')} — 300`;
    if (Math.abs(wantedFrame - easedFrame) >= 0.14) scheduleAnimation();
  }

  function scheduleAnimation() {
    if (animationQueued || reducedMotion.matches) return;
    animationQueued = true;
    requestAnimationFrame(animate);
  }

  function readScroll() {
    scrollQueued = false;
    if (reducedMotion.matches) return;
    const travel = Math.max(1, film.offsetHeight - window.innerHeight);
    const progress = Math.max(0, Math.min(1, -film.getBoundingClientRect().top / travel));
    wantedFrame = 1 + progress * (totalFrames - 1);
    progressFill.style.transform = `scaleX(${progress})`;
    stage.classList.toggle('phase-reveal', progress > 0.17);
    requestWindow(wantedFrame);
    scheduleAnimation();
  }

  function onScroll() {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(readScroll);
  }

  function setupReveals() {
    document.documentElement.classList.add('motion-ready');
    const elements = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) {
      elements.forEach((element) => element.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    elements.forEach((element) => observer.observe(element));
  }

  const menuToggle = document.querySelector('.menu-toggle');
  const nav = document.querySelector('.nav');
  const closeMenu = () => {
    nav.classList.remove('is-open');
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', 'Open navigation');
  };
  menuToggle.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open');
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  });
  nav.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
  document.querySelectorAll('a[href="#top"]').forEach((link) => link.addEventListener('click', (event) => {
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    closeMenu();
  }));
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeMenu(); });
  document.querySelector('[data-start-animation]')?.addEventListener('click', (event) => {
    event.preventDefault();
    const travel = Math.max(1, film.offsetHeight - window.innerHeight);
    window.scrollTo({ top: film.offsetTop + travel * 0.08, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  });

  const catalogue = {
    'oud-noor': { name: 'Oud Noor', image: 'assets/products/oud-noor.svg', prices: { 6: 899, 12: 1499 } },
    'rose-mehfil': { name: 'Rose Mehfil', image: 'assets/products/rose-mehfil.svg', prices: { 6: 749, 12: 1249 } },
    'amber-dusk': { name: 'Amber Dusk', image: 'assets/products/amber-dusk.svg', prices: { 50: 1299, 100: 2199 } },
    'sandal-mist': { name: 'Sandal Mist', image: 'assets/products/sandal-mist.svg', prices: { 50: 999, 100: 1799 } }
  };
  const bagDrawer = document.querySelector('.bag-drawer');
  const bagScrim = document.querySelector('.bag-scrim');
  const bagItems = document.querySelector('.bag-items');
  const bagEmpty = document.querySelector('.bag-empty');
  const bagSummary = document.querySelector('.bag-summary');
  const checkoutDialog = document.querySelector('dialog:not(.product-dialog).checkout-dialog');
  const cards = [...document.querySelectorAll('.product-card')];
  const grid = document.querySelector('.product-grid');
  const category = document.querySelector('.category-filter');
  const sort = document.querySelector('.sort-products');
  const search = document.querySelector('.product-search');
  const searchLabel = document.querySelector('.search-label');
  const productDialog = document.querySelector('.product-dialog');
  const dialogSize = productDialog.querySelector('.dialog-size');
  let selectedProduct = null;
  function updateDialogPrice() {
    productDialog.querySelector('.dialog-price').textContent = money(catalogue[selectedProduct].prices[dialogSize.value]);
  }
  cards.forEach((card) => card.querySelector('.product-image').addEventListener('click', (event) => {
    event.preventDefault();
    selectedProduct = card.dataset.product;
    const product = catalogue[selectedProduct];
    const image = productDialog.querySelector('.dialog-product-image');
    image.src = product.image;
    image.alt = product.name;
    productDialog.querySelector('h2').textContent = product.name;
    productDialog.querySelector('.dialog-category').textContent = card.dataset.category === 'attar' ? 'ATTAR' : 'PERFUME';
    productDialog.querySelector('.dialog-description').textContent = card.querySelector('.product-description').textContent;
    dialogSize.replaceChildren(...Object.keys(product.prices).map((size) => new Option(`${size} ml`, size)));
    dialogSize.value = card.querySelector('.size-select').value;
    updateDialogPrice();
    productDialog.showModal();
  }));
  dialogSize.addEventListener('change', updateDialogPrice);
  productDialog.querySelector('.product-close').addEventListener('click', () => productDialog.close());
  productDialog.addEventListener('click', (event) => { if (event.target === productDialog) productDialog.close(); });
  productDialog.querySelector('.dialog-add').addEventListener('click', () => {
    const size = dialogSize.value;
    const existing = bag.find((item) => item.id === selectedProduct && item.size === size);
    if (existing) existing.quantity += 1;
    else bag.push({ id: selectedProduct, size, quantity: 1 });
    productDialog.close();
    openBag();
  });
  let favorites = [];
  try {
    const saved = JSON.parse(localStorage.getItem('asharfi-favorites') || '[]');
    if (Array.isArray(saved)) favorites = saved.filter((id) => catalogue[id]);
  } catch (_) { favorites = []; }
  function updateCollection() {
    const query = search.value.trim().toLowerCase();
    const ordered = [...cards];
    if (sort.value !== 'featured') {
      const price = (card) => Math.min(...Object.values(catalogue[card.dataset.product].prices));
      ordered.sort((a, b) => (price(a) - price(b)) * (sort.value === 'low' ? 1 : -1));
    }
    let visible = 0;
    ordered.forEach((card) => {
      const id = card.dataset.product;
      const saved = favorites.includes(id);
      const matches = (category.value === 'all' || (category.value === 'saved' ? saved : card.dataset.category === category.value)) && (!query || card.textContent.toLowerCase().includes(query));
      card.hidden = !matches;
      if (matches) visible += 1;
      const button = card.querySelector('.favorite');
      button.textContent = saved ? '♥' : '♡';
      button.setAttribute('aria-pressed', String(saved));
      grid.append(card);
    });
    document.querySelector('.saved-count').textContent = String(favorites.length);
    document.querySelector('.catalogue-status').textContent = visible ? `${visible} fragrances` : 'No fragrances found. Try another search or collection.';
    try { localStorage.setItem('asharfi-favorites', JSON.stringify(favorites)); } catch (_) { /* Storage may be unavailable. */ }
  }
  document.querySelectorAll('.favorite').forEach((button) => button.addEventListener('click', () => {
    const id = button.dataset.favorite;
    favorites = favorites.includes(id) ? favorites.filter((entry) => entry !== id) : [...favorites, id];
    updateCollection();
  }));
  category.addEventListener('change', updateCollection);
  sort.addEventListener('change', updateCollection);
  search.addEventListener('input', updateCollection);
  document.querySelector('.search-trigger').addEventListener('click', () => {
    searchLabel.hidden = false;
    category.value = 'all';
    document.getElementById('shop').scrollIntoView();
    search.focus({ preventScroll: true });
    updateCollection();
  });
  document.querySelector('.saved-trigger').addEventListener('click', () => {
    category.value = 'saved';
    search.value = '';
    document.getElementById('shop').scrollIntoView();
    updateCollection();
  });
  updateCollection();
  const money = (amount) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
  let bag = [];
  try {
    const saved = JSON.parse(localStorage.getItem('selvaren-bag') || '[]');
    if (Array.isArray(saved)) bag = saved.filter((item) => catalogue[item.id]?.prices[item.size] && Number.isInteger(item.quantity) && item.quantity > 0);
  } catch (_) { bag = []; }

  const getSubtotal = () => bag.reduce((sum, item) => sum + catalogue[item.id].prices[item.size] * item.quantity, 0);
  function renderBag() {
    const count = bag.reduce((sum, item) => sum + item.quantity, 0);
    document.querySelectorAll('.bag-count').forEach((badge) => { badge.textContent = String(count); });
    bagItems.innerHTML = bag.map((item) => {
      const product = catalogue[item.id];
      return `<article class="bag-item" data-id="${item.id}" data-size="${item.size}"><img src="${product.image}" alt=""><div><h3 class="bag-item-title">${product.name}</h3><p class="bag-item-meta">${item.size} ML</p><div class="bag-quantity"><button type="button" data-quantity="-1" aria-label="Remove one ${product.name}">−</button><span>${item.quantity}</span><button type="button" data-quantity="1" aria-label="Add one ${product.name}">+</button><button class="remove-item" type="button" data-remove>REMOVE</button></div></div><span class="bag-item-price">${money(product.prices[item.size] * item.quantity)}</span></article>`;
    }).join('');
    const hasItems = bag.length > 0;
    bagEmpty.hidden = hasItems;
    bagSummary.hidden = !hasItems;
    document.querySelector('.bag-subtotal').textContent = money(getSubtotal());
    document.querySelector('.checkout-total strong').textContent = money(getSubtotal());
    try { localStorage.setItem('selvaren-bag', JSON.stringify(bag)); } catch (_) { /* Storage may be unavailable. */ }
  }
  function openBag() {
    renderBag();
    bagScrim.hidden = false;
    requestAnimationFrame(() => bagScrim.classList.add('is-visible'));
    bagDrawer.classList.add('is-open');
    bagDrawer.setAttribute('aria-hidden', 'false');
    document.body.classList.add('bag-active');
    document.querySelector('.bag-close').focus();
  }
  function closeBag() {
    bagDrawer.classList.remove('is-open');
    bagScrim.classList.remove('is-visible');
    bagDrawer.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('bag-active');
    window.setTimeout(() => { if (!bagDrawer.classList.contains('is-open')) bagScrim.hidden = true; }, 380);
  }
  document.querySelector('.bag-trigger').addEventListener('click', openBag);
  document.querySelector('.bag-close').addEventListener('click', closeBag);
  document.querySelector('.continue-shopping').addEventListener('click', closeBag);
  bagScrim.addEventListener('click', closeBag);
  document.querySelectorAll('[data-add]').forEach((button) => button.addEventListener('click', () => {
    const id = button.dataset.add;
    const size = document.querySelector(`#size-${id}`).value;
    const existing = bag.find((item) => item.id === id && item.size === size);
    if (existing) existing.quantity += 1;
    else bag.push({ id, size, quantity: 1 });
    renderBag();
    openBag();
  }));
  document.querySelectorAll('.size-select').forEach((select) => select.addEventListener('change', () => {
    const id = select.id.replace('size-', '');
    const card = select.closest('.product-card');
    card.querySelector('.product-price').textContent = money(catalogue[id].prices[select.value]);
  }));
  bagItems.addEventListener('click', (event) => {
    const row = event.target.closest('.bag-item');
    if (!row) return;
    const { id, size } = row.dataset;
    const item = bag.find((entry) => entry.id === id && entry.size === size);
    if (!item) return;
    if (event.target.closest('[data-remove]')) bag = bag.filter((entry) => entry !== item);
    else if (event.target.closest('[data-quantity]')) {
      item.quantity += Number(event.target.closest('[data-quantity]').dataset.quantity);
      if (item.quantity < 1) bag = bag.filter((entry) => entry !== item);
    } else return;
    renderBag();
  });
  document.querySelector('.checkout-button').addEventListener('click', () => {
    closeBag();
    checkoutDialog.showModal();
    document.querySelector('.checkout-close').focus();
  });
  document.querySelector('.checkout-close').addEventListener('click', () => checkoutDialog.close());
  checkoutDialog.addEventListener('click', (event) => { if (event.target === checkoutDialog) checkoutDialog.close(); });
  document.querySelector('.checkout-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const firstName = new FormData(form).get('firstName').trim();
    const reference = `SEL-${Date.now().toString().slice(-7)}`;
    form.hidden = true;
    const success = document.querySelector('.order-success');
    success.hidden = false;
    success.querySelector('h2').replaceChildren(document.createTextNode(`Thank you, ${firstName}`), document.createElement('br'), Object.assign(document.createElement('em'), { textContent: 'for choosing us.' }));
    success.querySelector('.order-reference').textContent = `Your sample order ${reference} has been recorded in this preview.`;
    bag = [];
    renderBag();
  });
  document.querySelector('.success-close').addEventListener('click', () => {
    checkoutDialog.close();
    document.querySelector('.checkout-form').hidden = false;
    document.querySelector('.order-success').hidden = true;
    document.querySelector('.checkout-form').reset();
  });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeBag(); });
  renderBag();

  reducedMotion.addEventListener?.('change', () => {
    if (reducedMotion.matches) {
      wantedFrame = easedFrame = 1;
      stage.classList.remove('phase-reveal');
      drawNearest(1);
      requestWindow(1);
    } else onScroll();
  });

  sizeCanvas();
  requestWindow(1);
  setupReveals();
  window.addEventListener('resize', () => { sizeCanvas(); onScroll(); }, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
})();
