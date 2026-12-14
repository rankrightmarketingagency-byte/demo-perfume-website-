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
  document.querySelector('[data-start-animation]').addEventListener('click', (event) => {
    event.preventDefault();
    const travel = Math.max(1, film.offsetHeight - window.innerHeight);
    window.scrollTo({ top: film.offsetTop + travel * 0.08, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  });

  const catalogue = {
    'oud-wood': { name: 'Oud Wood', image: 'assets/frames/frame_000001.jpg', prices: { 50: 185, 100: 295 } },
    rosewood: { name: 'Rosewood Veil', image: 'assets/frames/frame_000074.jpg', prices: { 50: 165, 100: 265 } },
    amber: { name: 'Amber Nocturne', image: 'assets/frames/frame_000188.jpg', prices: { 50: 175, 100: 280 } }
  };
  const bagDrawer = document.querySelector('.bag-drawer');
  const bagScrim = document.querySelector('.bag-scrim');
  const bagItems = document.querySelector('.bag-items');
  const bagEmpty = document.querySelector('.bag-empty');
  const bagSummary = document.querySelector('.bag-summary');
  const checkoutDialog = document.querySelector('.checkout-dialog');
  const money = (amount) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(amount);
  let bag = [];
  try {
    const saved = JSON.parse(localStorage.getItem('selvaren-bag') || '[]');
    if (Array.isArray(saved)) bag = saved.filter((item) => catalogue[item.id] && ['50', '100'].includes(String(item.size)) && Number.isInteger(item.quantity) && item.quantity > 0);
  } catch (_) { bag = []; }

  const getSubtotal = () => bag.reduce((sum, item) => sum + catalogue[item.id].prices[item.size] * item.quantity, 0);
  function renderBag() {
    const count = bag.reduce((sum, item) => sum + item.quantity, 0);
    document.querySelectorAll('.bag-count').forEach((badge) => { badge.textContent = String(count); });
    bagItems.innerHTML = bag.map((item) => {
      const product = catalogue[item.id];
      return `<article class="bag-item" data-key="${item.id}-${item.size}"><img src="${product.image}" alt=""><div><h3 class="bag-item-title">${product.name}</h3><p class="bag-item-meta">EAU DE PARFUM · ${item.size} ML</p><div class="bag-quantity"><button type="button" data-quantity="-1" aria-label="Remove one ${product.name}">−</button><span>${item.quantity}</span><button type="button" data-quantity="1" aria-label="Add one ${product.name}">+</button><button class="remove-item" type="button" data-remove>REMOVE</button></div></div><span class="bag-item-price">${money(product.prices[item.size] * item.quantity)}</span></article>`;
    }).join('');
    const hasItems = bag.length > 0;
    bagEmpty.hidden = hasItems;
    bagSummary.hidden = !hasItems;
    document.querySelector('.bag-subtotal').textContent = money(getSubtotal());
    document.querySelector('.checkout-total strong').textContent = money(getSubtotal());
    localStorage.setItem('selvaren-bag', JSON.stringify(bag));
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
    const productId = id === 'oud' ? 'oud-wood' : id;
    const card = select.closest('.product-card');
    card.querySelector('.product-price').textContent = money(catalogue[productId].prices[select.value]);
  }));
  bagItems.addEventListener('click', (event) => {
    const row = event.target.closest('.bag-item');
    if (!row) return;
    const [id, size] = row.dataset.key.split('-');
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
    success.querySelector('h2').innerHTML = `Thank you, ${firstName}<br><em>for choosing us.</em>`;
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
