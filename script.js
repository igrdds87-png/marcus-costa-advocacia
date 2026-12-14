(function () {
  'use strict';

  const VALID_SCREENS = ['inicio', 'sobre', 'atuacao', 'obra', 'midia', 'plantao'];

  const body = document.body;
  const preloader = document.getElementById('preloader');
  const screens = document.querySelectorAll('.screen');
  const navTriggers = document.querySelectorAll('[data-target]');
  const desktopLinks = document.querySelectorAll('.nav-link');
  const mobileLinks = document.querySelectorAll('.mobile-nav-link');
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const mobileDrawer = document.getElementById('mobile-drawer');

  function setDrawerState(isOpen) {
    mobileMenuBtn.classList.toggle('is-open', isOpen);
    mobileDrawer.classList.toggle('is-open', isOpen);
    mobileMenuBtn.setAttribute('aria-expanded', String(isOpen));
    mobileDrawer.setAttribute('aria-hidden', String(!isOpen));

    // Mantém ícone do botão visível em branco quando a gaveta azul marinho estiver aberta
    if (isOpen) {
      mobileMenuBtn.style.color = '#FFFFFF';
    } else {
      mobileMenuBtn.style.color = '';
    }
  }

  function navigateTo(targetId, updateHash = true) {
    if (!VALID_SCREENS.includes(targetId)) {
      targetId = 'inicio';
    }

    body.setAttribute('data-active', targetId);

    screens.forEach((screen) => {
      const isActive = screen.dataset.screen === targetId;
      screen.classList.toggle('is-active', isActive);
    });

    desktopLinks.forEach((link) => {
      link.classList.toggle('is-current', link.dataset.target === targetId);
    });

    mobileLinks.forEach((link) => {
      link.classList.toggle('is-current', link.dataset.target === targetId);
    });

    if (updateHash) {
      const nextHash = targetId === 'inicio' ? '' : `#${targetId}`;
      if (window.location.hash !== nextHash) {
        history.pushState(null, '', nextHash || window.location.pathname);
      }
    }

    // No mobile, garante retorno ao topo ao trocar de tela
    if (window.innerWidth < 900) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    setDrawerState(false);
  }

  // Clique nos itens de navegação e CTAs internos
  navTriggers.forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const target = trigger.dataset.target;
      if (target) {
        navigateTo(target, true);
      }
    });
  });

  // Toggle da gaveta mobile
  if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener('click', () => {
      const isOpen = mobileDrawer.classList.contains('is-open');
      setDrawerState(!isOpen);
    });
  }

  // Fecha gaveta com Escape
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && mobileDrawer.classList.contains('is-open')) {
      setDrawerState(false);
    }
  });

  // Sincroniza com hash inicial e navegação do histórico
  function syncFromHash() {
    const hash = window.location.hash.replace('#', '').trim();
    const initial = VALID_SCREENS.includes(hash) ? hash : 'inicio';
    navigateTo(initial, false);
  }

  window.addEventListener('hashchange', syncFromHash);
  syncFromHash();

  // Tela de carregamento personalizada (~1.5s)
  window.addEventListener('load', () => {
    setTimeout(() => {
      if (preloader) {
        preloader.classList.add('is-done');
      }
    }, 1450);
  });
})();
