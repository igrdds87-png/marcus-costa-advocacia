(function () {
  'use strict';

  const VALID_SCREENS = ['inicio', 'sobre', 'atuacao', 'obra', 'midia', 'contato'];
  const HASH_ALIASES = { plantao: 'contato' };

  const body = document.body;
  const preloader = document.getElementById('preloader');
  const screens = document.querySelectorAll('.screen');
  const navTriggers = document.querySelectorAll('[data-target]');
  const desktopLinks = document.querySelectorAll('.nav-link');
  const navLinksGroup = document.getElementById('nav-links-group');
  const navIndicator = document.getElementById('nav-indicator');
  const mobileLinks = document.querySelectorAll('.mobile-nav-link');
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const mobileDrawer = document.getElementById('mobile-drawer');
  const counterCurrent = document.getElementById('counter-current');

  let currentScreenId = 'inicio';

  /* ========================================================================
     1. LINHA ATIVA DESLIZANTE NO MENU SUPERIOR
     ======================================================================== */

  function updateNavIndicator(targetId) {
    if (!navIndicator || !navLinksGroup) return;
    const activeLink = navLinksGroup.querySelector(`.nav-link[data-target="${targetId}"]`);
    if (!activeLink) {
      navIndicator.style.opacity = '0';
      return;
    }
    const groupRect = navLinksGroup.getBoundingClientRect();
    const linkRect = activeLink.getBoundingClientRect();
    const offsetX = linkRect.left - groupRect.left;

    navIndicator.style.width = `${linkRect.width}px`;
    navIndicator.style.transform = `translateX(${offsetX}px)`;
    navIndicator.style.opacity = '1';
  }

  /* ========================================================================
     2. CONTADOR MINIMALISTA DE SEÇÃO (01 / 06)
     ======================================================================== */

  function updateCounter(targetId) {
    if (!counterCurrent) return;
    const index = VALID_SCREENS.indexOf(targetId);
    const formatted = String(index + 1).padStart(2, '0');
    if (counterCurrent.textContent === formatted) return;

    counterCurrent.classList.add('is-changing');
    setTimeout(() => {
      counterCurrent.textContent = formatted;
      counterCurrent.classList.remove('is-changing');
    }, 180);
  }

  /* ========================================================================
     3. GAVETA MOBILE & NAVEGAÇÃO ENTRE TELAS
     ======================================================================== */

  function setDrawerState(isOpen) {
    if (!mobileMenuBtn || !mobileDrawer) return;
    mobileMenuBtn.classList.toggle('is-open', isOpen);
    mobileDrawer.classList.toggle('is-open', isOpen);
    mobileMenuBtn.setAttribute('aria-expanded', String(isOpen));
    mobileDrawer.setAttribute('aria-hidden', String(!isOpen));
    mobileMenuBtn.style.color = isOpen ? '#FFFFFF' : '';
  }

  function navigateTo(rawId, updateHash = true) {
    const mapped = HASH_ALIASES[rawId] || rawId;
    const targetId = VALID_SCREENS.includes(mapped) ? mapped : 'inicio';
    currentScreenId = targetId;

    body.setAttribute('data-active', targetId);

    screens.forEach((screen) => {
      const isActive = screen.dataset.screen === targetId;
      screen.classList.toggle('is-active', isActive);
      if (isActive && window.innerWidth < 900) {
        screen.scrollTop = 0;
      }
    });

    desktopLinks.forEach((link) => {
      link.classList.toggle('is-current', link.dataset.target === targetId);
    });

    mobileLinks.forEach((link) => {
      link.classList.toggle('is-current', link.dataset.target === targetId);
    });

    updateNavIndicator(targetId);
    updateCounter(targetId);

    if (updateHash) {
      const nextHash = targetId === 'inicio' ? '' : `#${targetId}`;
      if (window.location.hash !== nextHash) {
        history.pushState(null, '', nextHash || window.location.pathname);
      }
    }

    setDrawerState(false);
  }

  navTriggers.forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const target = trigger.dataset.target;
      if (target) navigateTo(target, true);
    });
  });

  if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener('click', () => {
      const isOpen = mobileDrawer.classList.contains('is-open');
      setDrawerState(!isOpen);
    });
  }

  /* Navegação por Teclado (Setas Esquerda/Direita + Escape) */
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && mobileDrawer && mobileDrawer.classList.contains('is-open')) {
      setDrawerState(false);
      return;
    }

    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (mobileDrawer && mobileDrawer.classList.contains('is-open')) return;

    const currentIndex = VALID_SCREENS.indexOf(currentScreenId);
    if (event.key === 'ArrowRight') {
      const nextIndex = (currentIndex + 1) % VALID_SCREENS.length;
      navigateTo(VALID_SCREENS[nextIndex], true);
    } else if (event.key === 'ArrowLeft') {
      const prevIndex = (currentIndex - 1 + VALID_SCREENS.length) % VALID_SCREENS.length;
      navigateTo(VALID_SCREENS[prevIndex], true);
    }
  });

  function syncFromHash() {
    const hash = window.location.hash.replace('#', '').trim();
    navigateTo(hash || 'inicio', false);
  }

  window.addEventListener('hashchange', syncFromHash);
  window.addEventListener('resize', () => updateNavIndicator(currentScreenId));
  syncFromHash();

  /* Tela de Carregamento Personalizada (~1.5s) */
  window.addEventListener('load', () => {
    updateNavIndicator(currentScreenId);
    setTimeout(() => {
      if (preloader) preloader.classList.add('is-done');
    }, 1450);
  });

  /* ========================================================================
     4. INTERAÇÕES DESKTOP (CURSOR EDITORIAL, AMBIENT GLOW, MAGNÉTICO, 3D)
     ======================================================================== */

  const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!isFinePointer || prefersReducedMotion) return;

  const cursorDot = document.getElementById('cursor-dot');
  const cursorRing = document.getElementById('cursor-ring');
  const ambientGlow = document.getElementById('ambient-glow');

  if (cursorDot && cursorRing) {
    body.classList.add('has-custom-cursor');

    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    let ringX = mouseX;
    let ringY = mouseY;
    let glowX = mouseX;
    let glowY = mouseY;
    let isVisible = false;

    document.addEventListener('mousemove', (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      if (!isVisible) {
        isVisible = true;
        body.classList.add('cursor-visible');
      }
    });

    document.addEventListener('mouseleave', () => {
      isVisible = false;
      body.classList.remove('cursor-visible', 'cursor-hover', 'cursor-view');
    });

    // Delegação de hover para links, botões e itens com "VER ↗"
    document.addEventListener('mouseover', (e) => {
      const viewEl = e.target.closest('[data-cursor="view"]');
      if (viewEl) {
        body.classList.add('cursor-view');
        body.classList.remove('cursor-hover');
        return;
      }
      const interactiveEl = e.target.closest('a, button');
      if (interactiveEl) {
        body.classList.add('cursor-hover');
        body.classList.remove('cursor-view');
      }
    });

    document.addEventListener('mouseout', (e) => {
      const related = e.relatedTarget;
      if (!related || !related.closest('[data-cursor="view"]')) {
        body.classList.remove('cursor-view');
      }
      if (!related || !related.closest('a, button')) {
        body.classList.remove('cursor-hover');
      }
    });

    // Loop único otimizado com requestAnimationFrame
    function animatePointer() {
      // Ponto central acompanha direto
      cursorDot.style.transform = `translate3d(${mouseX - 2.5}px, ${mouseY - 2.5}px, 0)`;

      // Anel externo com lerp suave
      ringX += (mouseX - ringX) * 0.16;
      ringY += (mouseY - ringY) * 0.16;
      const ringW = cursorRing.offsetWidth || 34;
      const ringH = cursorRing.offsetHeight || 34;
      cursorRing.style.transform = `translate3d(${ringX - ringW / 2}px, ${ringY - ringH / 2}px, 0)`;

      // Iluminação ambiente ainda mais lenta e orgânica
      if (ambientGlow) {
        glowX += (mouseX - glowX) * 0.045;
        glowY += (mouseY - glowY) * 0.045;
        ambientGlow.style.setProperty('--glow-x', `${glowX.toFixed(1)}px`);
        ambientGlow.style.setProperty('--glow-y', `${glowY.toFixed(1)}px`);
      }

      requestAnimationFrame(animatePointer);
    }

    requestAnimationFrame(animatePointer);
  }

  /* Botões Pílula Magnéticos */
  const magneticButtons = document.querySelectorAll('.magnetic-btn');
  magneticButtons.forEach((btn) => {
    const strength = 0.22;

    btn.addEventListener('mousemove', (e) => {
      const rect = btn.getBoundingClientRect();
      const relX = e.clientX - (rect.left + rect.width / 2);
      const relY = e.clientY - (rect.top + rect.height / 2);
      btn.style.transform = `translate3d(${(relX * strength).toFixed(1)}px, ${(relY * strength).toFixed(1)}px, 0)`;
    });

    btn.addEventListener('mouseleave', () => {
      btn.style.transform = 'translate3d(0, 0, 0)';
    });
  });

  /* Perspectiva 3D e Reflexo Especular (Livro e Revistas) */
  const tiltCards = document.querySelectorAll('.tilt-card');
  tiltCards.forEach((card) => {
    const maxDeg = parseFloat(card.dataset.tiltMax) || 7;
    const isBook = card.classList.contains('book-mockup');

    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;

      const rotateY = (px - 0.5) * (maxDeg * 2);
      const rotateX = (0.5 - py) * (maxDeg * 2);

      card.classList.add('is-tilting');
      card.style.transform = `rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateZ(6px)`;
      card.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
    });

    card.addEventListener('mouseleave', () => {
      card.classList.remove('is-tilting');
      card.style.transform = isBook ? 'rotateY(-6deg) rotateX(2deg)' : 'rotateX(0deg) rotateY(0deg)';
    });
  });
})();
