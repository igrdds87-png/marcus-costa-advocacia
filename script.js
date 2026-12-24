(function () {
  'use strict';

  const VALID_SCREENS = ['inicio', 'sobre', 'equipe', 'atuacao', 'obra', 'midia', 'contato'];
  const HASH_ALIASES = { plantao: 'contato' };

  const body = document.body;
  const screensMap = {};
  document.querySelectorAll('.screen').forEach((el) => {
    screensMap[el.dataset.screen] = el;
  });

  const navTriggers = document.querySelectorAll('[data-target], [data-section]');
  const islandLinks = document.querySelectorAll('.mc-nav-link');
  const glassIsland = document.getElementById('mc-desktop-nav');
  const glassIndicator = document.getElementById('mc-nav-pill');
  const orbLinks = document.querySelectorAll('.mc-drawer-link');
  const orbMenuBtn = document.getElementById('mc-mobile-orb');
  const orbBackdrop = document.getElementById('mc-orb-backdrop');
  const orbPanel = document.getElementById('mc-mobile-drawer');
  const counterBtn = document.getElementById('screen-counter');
  const counterCurrent = document.getElementById('counter-current');

  const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasGSAP = typeof window.gsap !== 'undefined';
  const hasTHREE = typeof window.THREE !== 'undefined';

  let currentScreenId = 'inicio';
  let isTransitioning = false;
  let pendingNav = null;
  let counterTarget = '';
  const BASE_TITLE = document.title;
  let isOrbOpen = false;
  let webglBgController = null;
  let book3DController = null;

  /* ========================================================================
     1. ENGINE WEBGL DE FUNDO NA CAPA (THREE.JS + CUSTOM GLSL FBM SHADER)
     ======================================================================== */

  function initWebGLBackground() {
    const canvas = document.getElementById('webgl-bg');
    if (!canvas || !hasTHREE) return null;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      return null;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 768 ? 1 : 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const uniforms = {
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) }
    };

    const vertexShader = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position, 1.0);
      }
    `;

    const fragmentShader = `
      precision highp float;
      uniform float uTime;
      uniform vec2 uResolution;
      uniform vec2 uMouse;
      varying vec2 vUv;

      // Simplex 2D Noise
      vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
      float snoise(vec2 v) {
        const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                           -0.577350269189626, 0.024390243902439);
        vec2 i  = floor(v + dot(v, C.yy));
        vec2 x0 = v - i + dot(i, C.xx);
        vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec4 x12 = x0.xyxy + C.xxzz;
        x12.xy -= i1;
        i = mod(i, 289.0);
        vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
        vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
        m = m * m;
        m = m * m;
        vec3 x = 2.0 * fract(p * C.www) - 1.0;
        vec3 h = abs(x) - 0.5;
        vec3 ox = floor(x + 0.5);
        vec3 a0 = x - ox;
        m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
        vec3 g;
        g.x = a0.x * x0.x + h.x * x0.y;
        g.yz = a0.yz * x12.xz + h.yz * x12.yw;
        return 130.0 * dot(m, g);
      }

      // Fractional Brownian Motion (5 oitavas)
      float fbm(vec2 p) {
        float value = 0.0;
        float amplitude = 0.5;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        for (int i = 0; i < 5; i++) {
          value += amplitude * snoise(p);
          p = rot * p * 2.02;
          amplitude *= 0.5;
        }
        return value;
      }

      void main() {
        vec2 st = gl_FragCoord.xy / uResolution.xy;
        float aspect = uResolution.x / uResolution.y;
        vec2 p = vec2((st.x - 0.5) * aspect, st.y - 0.5);

        vec2 mouseOffset = (uMouse - 0.5) * 0.35;
        float t = uTime * 0.09;

        // Domain warping para seda líquida / névoa arquitetônica
        vec2 q = vec2(
          fbm(p * 1.35 + vec2(t, t * 0.6) + mouseOffset * 0.6),
          fbm(p * 1.35 + vec2(-t * 0.7, t * 0.9) - mouseOffset * 0.4)
        );

        vec2 r = vec2(
          fbm(p * 1.8 + 1.9 * q + vec2(1.7, 9.2) + t * 0.5),
          fbm(p * 1.8 + 1.9 * q + vec2(8.3, 2.8) - t * 0.4)
        );

        float f = fbm(p * 1.5 + 1.6 * r);
        float blend = clamp(f * 0.5 + 0.5, 0.0, 1.0);

        // Paleta abissal: #060E1A -> #0F1D32 -> #1A2F4F + veios azul-prata
        vec3 colAbyss  = vec3(0.024, 0.055, 0.102);
        vec3 colNavy   = vec3(0.059, 0.114, 0.196);
        vec3 colSlate  = vec3(0.102, 0.184, 0.310);
        vec3 colSilver = vec3(0.560, 0.660, 0.790);

        vec3 color = mix(colAbyss, colNavy, smoothstep(0.15, 0.65, blend));
        color = mix(color, colSlate, smoothstep(0.45, 0.92, length(q) * 0.85));

        // Sutis veios luminosos azul-prata
        float vein = smoothstep(0.62, 0.96, abs(f + length(r) * 0.32));
        color += colSilver * vein * 0.085;

        // Resposta orgânica de luz próxima ao cursor
        float mouseDist = distance(st, uMouse);
        float glow = exp(-mouseDist * 3.2) * 0.075;
        color += vec3(0.45, 0.62, 0.85) * glow;

        // Vinheta editorial discreta
        float vig = 1.0 - smoothstep(0.45, 1.35, length(p));
        color *= mix(0.76, 1.0, vig);

        gl_FragColor = vec4(color, 1.0);
      }
    `;

    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      depthWrite: false
    });

    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    scene.add(mesh);

    let targetMouseX = 0.5;
    let targetMouseY = 0.5;
    let isRunning = true;
    let rafId = null;
    const clock = new THREE.Clock();

    window.addEventListener('mousemove', (e) => {
      targetMouseX = e.clientX / window.innerWidth;
      targetMouseY = 1.0 - e.clientY / window.innerHeight;
    });

    window.addEventListener('resize', () => {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 768 ? 1 : 1.5));
      renderer.setSize(window.innerWidth, window.innerHeight);
      uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
    });

    function renderLoop() {
      if (!isRunning) return;
      rafId = requestAnimationFrame(renderLoop);
      uniforms.uTime.value += clock.getDelta();
      uniforms.uMouse.value.x += (targetMouseX - uniforms.uMouse.value.x) * 0.05;
      uniforms.uMouse.value.y += (targetMouseY - uniforms.uMouse.value.y) * 0.05;
      renderer.render(scene, camera);
    }

    renderLoop();

    return {
      canvas,
      setActive(active) {
        if (active) {
          if (!isRunning) {
            isRunning = true;
            clock.getDelta();
            renderLoop();
          }
          if (hasGSAP) {
            gsap.killTweensOf(canvas);
            gsap.to(canvas, { autoAlpha: 1, duration: 0.65, ease: 'power2.out' });
          } else {
            canvas.style.opacity = '1';
          }
        } else {
          if (hasGSAP) {
            gsap.killTweensOf(canvas);
            gsap.to(canvas, {
              autoAlpha: 0,
              duration: 0.55,
              ease: 'power2.inOut',
              onComplete: () => {
                if (currentScreenId !== 'inicio') {
                  isRunning = false;
                  if (rafId) cancelAnimationFrame(rafId);
                }
              }
            });
          } else {
            canvas.style.opacity = '0';
            isRunning = false;
          }
        }
      }
    };
  }

  /* ========================================================================
     2. LIVRO 3D INTERATIVO REAL NA ABA OBRA (THREE.JS + CANVAS 2D TEXTURE)
     ======================================================================== */

  function loadFrontCoverTexture() {
    const loader = new THREE.TextureLoader();
    const tex = loader.load('public/images/capa-livro.jpg');
    tex.anisotropy = 8;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createBackCoverTexture() {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 1536;
    const ctx = c.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
    grad.addColorStop(0, '#1C1D20');
    grad.addColorStop(1, '#0D0E10');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.strokeStyle = 'rgba(184, 196, 212, 0.2)';
    ctx.lineWidth = 2;
    ctx.strokeRect(86, 86, c.width - 172, c.height - 172);

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(240, 239, 234, 0.68)';
    ctx.font = 'italic 300 42px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('Garantias fundamentais e', c.width / 2, 720);
    ctx.fillText('prática no Processo Penal.', c.width / 2, 776);

    ctx.fillStyle = 'rgba(184, 196, 212, 0.55)';
    ctx.font = '400 22px Inter, sans-serif';
    ctx.fillText('OAB/AP 4106  ·  EDITORA VISEU', c.width / 2, 1360);

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  function createSpineTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 1536;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#111214';
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.fillStyle = 'rgba(184, 196, 212, 0.3)';
    ctx.fillRect(24, 96, c.width - 48, 2);
    ctx.fillRect(24, c.height - 98, c.width - 48, 2);

    ctx.save();
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F0EFEA';
    ctx.font = '400 40px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('AUDIÊNCIA DE CUSTÓDIA  ·  MARCUS COSTA', 0, 0);
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  function createPagesTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#EAE6DC';
    ctx.fillRect(0, 0, c.width, c.height);

    for (let x = 0; x < c.width; x += 3) {
      ctx.fillStyle = x % 6 === 0 ? 'rgba(110, 102, 90, 0.18)' : 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(x, 0, 1, c.height);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function initBook3D() {
    const canvas = document.getElementById('book-3d-canvas');
    if (!canvas || !hasTHREE) return null;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      return null;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0.15, 6.2);

    // Iluminação de estúdio
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 0.95);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9ab6db, 0.45);
    rimLight.position.set(-5, -2, -4);
    scene.add(rimLight);

    const pointerLight = new THREE.PointLight(0xd8e6fa, 0.55, 14);
    pointerLight.position.set(2, 1.5, 4);
    scene.add(pointerLight);

    // Geometria realista de livro capa dura (largura, altura, espessura)
    const pagesTex = createPagesTexture();
    const pagesMat = new THREE.MeshStandardMaterial({ map: pagesTex, roughness: 0.85, metalness: 0.02 });
    const frontMat = new THREE.MeshPhysicalMaterial({
      map: loadFrontCoverTexture(),
      roughness: 0.45,
      metalness: 0.05,
      clearcoat: 0.25,
      clearcoatRoughness: 0.4
    });
    const backMat = new THREE.MeshPhysicalMaterial({
      map: createBackCoverTexture(),
      roughness: 0.55,
      metalness: 0.06,
      clearcoat: 0.18,
      clearcoatRoughness: 0.5
    });
    const spineMat = new THREE.MeshPhysicalMaterial({
      map: createSpineTexture(),
      roughness: 0.48,
      metalness: 0.08,
      clearcoat: 0.25,
      clearcoatRoughness: 0.4
    });

    // Ordem das faces no BoxGeometry: [+x direita(páginas), -x esquerda(lombada), +y topo(páginas), -y base(páginas), +z frente(capa), -z trás(contracapa)]
    const bookGeo = new THREE.BoxGeometry(2.15, 3.22, 0.34);
    const bookMesh = new THREE.Mesh(bookGeo, [
      pagesMat,
      spineMat,
      pagesMat,
      pagesMat,
      frontMat,
      backMat
    ]);

    const bookGroup = new THREE.Group();
    bookGroup.add(bookMesh);
    scene.add(bookGroup);

    // Estado de rotação com inércia/amortecimento suave
    let targetRotY = -0.36;
    let targetRotX = 0.08;
    let currentRotY = targetRotY;
    let currentRotX = targetRotX;
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let isActive = false;
    let rafId = null;
    const clock = new THREE.Clock();

    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      renderer.setSize(rect.width, rect.height, false);
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
    }

    function onPointerDown(e) {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    }

    function onPointerMove(e) {
      const rect = canvas.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      pointerLight.position.set(nx * 4.5, ny * 3.5, 4.2);

      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;

      targetRotY += dx * 0.011;
      if (e.pointerType !== 'touch') targetRotX += dy * 0.008;
      targetRotX = Math.max(-0.75, Math.min(0.75, targetRotX));
    }

    function onPointerUp(e) {
      isDragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch (_) {}
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('resize', resize);

    function renderLoop() {
      if (!isActive) return;
      rafId = requestAnimationFrame(renderLoop);
      const elapsed = clock.getElapsedTime();

      if (!isDragging) {
        targetRotY += 0.0032;
      }

      currentRotY += (targetRotY - currentRotY) * 0.08;
      currentRotX += (targetRotX - currentRotX) * 0.08;

      bookGroup.rotation.y = currentRotY;
      bookGroup.rotation.x = currentRotX;
      bookGroup.position.y = Math.sin(elapsed * 1.4) * 0.065;

      renderer.render(scene, camera);
    }

    // Atualiza texturas de texto quando as fontes carregarem
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        backMat.map = createBackCoverTexture();
        backMat.needsUpdate = true;
        spineMat.map = createSpineTexture();
        spineMat.needsUpdate = true;
      });
    }

    return {
      setActive(active) {
        if (active && isActive) {
          resize();
          return;
        }
        isActive = active;
        if (active) {
          resize();
          renderLoop();
        } else if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      }
    };
  }

  /* ========================================================================
     3. MENU LIQUID GLASS (GOTA DESLIZANTE + ORBE MOBILE) & CONTADOR 01 / 06
     ======================================================================== */

  function updateNavIndicator(targetId) {
    if (!glassIndicator || !glassIsland) return;
    const activeLink = glassIsland.querySelector(`.mc-nav-link[data-section="${targetId}"]`);
    if (!activeLink) {
      if (hasGSAP) {
        gsap.to(glassIndicator, { opacity: 0, duration: 0.3, ease: 'power2.out' });
      } else {
        glassIndicator.style.opacity = '0';
      }
      return;
    }

    const offsetLeft = activeLink.offsetLeft;
    const offsetWidth = activeLink.offsetWidth;

    if (hasGSAP) {
      gsap.to(glassIndicator, {
        x: offsetLeft,
        width: offsetWidth,
        opacity: 1,
        duration: 0.6,
        ease: 'expo.out'
      });
    } else {
      glassIndicator.style.transform = `translateX(${offsetLeft}px)`;
      glassIndicator.style.width = `${offsetWidth}px`;
      glassIndicator.style.opacity = '1';
    }
  }

  function updateCounter(targetId) {
    if (!counterCurrent) return;
    const index = VALID_SCREENS.indexOf(targetId);
    const formatted = String(index + 1).padStart(2, '0');
    if (counterTarget === formatted) return;
    counterTarget = formatted;

    if (hasGSAP && !prefersReducedMotion) {
      gsap.killTweensOf(counterCurrent);
      gsap.to(counterCurrent, {
        yPercent: -100,
        opacity: 0,
        duration: 0.2,
        ease: 'power2.in',
        onComplete: () => {
          counterCurrent.textContent = formatted;
          gsap.fromTo(
            counterCurrent,
            { yPercent: 100, opacity: 0 },
            { yPercent: 0, opacity: 1, duration: 0.35, ease: 'power3.out' }
          );
        }
      });
    } else {
      counterCurrent.textContent = formatted;
    }
  }

  /* ========================================================================
     4. COREOGRAFIA DE TRANSIÇÃO ENTRE TELAS (GSAP TIMELINE)
     ======================================================================== */

  function animateScreenIn(screenEl) {
    if (!hasGSAP || prefersReducedMotion) return;

    const rises = screenEl.querySelectorAll('.anim-rise');
    const fades = screenEl.querySelectorAll('.anim-fade');
    const medias = screenEl.querySelectorAll('.anim-media');

    const tl = gsap.timeline();

    if (rises.length) {
      tl.fromTo(
        rises,
        { yPercent: 105, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 0.85, stagger: 0.08, ease: 'power4.out' },
        0.04
      );
    }

    if (fades.length) {
      tl.fromTo(
        fades,
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.72, stagger: 0.07, ease: 'power3.out' },
        0.16
      );
    }

    if (medias.length) {
      medias.forEach((media) => {
        const img = media.querySelector('img');
        tl.fromTo(
          media,
          { clipPath: 'inset(0% 0% 100% 0%)' },
          { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.95, ease: 'power4.out' },
          0.1
        );
        if (img) {
          tl.fromTo(
            img,
            { scale: 1.06 },
            { scale: 1.0, duration: 1.15, ease: 'power3.out' },
            0.1
          );
        }
      });
    }
  }

  function setOrbState(open) {
    if (!orbMenuBtn || !orbPanel || !orbBackdrop) return;
    isOrbOpen = open;
    orbMenuBtn.classList.toggle('is-open', open);
    orbMenuBtn.setAttribute('aria-expanded', String(open));
    orbMenuBtn.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    if (open && orbLinks[0]) setTimeout(() => { if (isOrbOpen) orbLinks[0].focus({ preventScroll: true }); }, 140);
    orbPanel.setAttribute('aria-hidden', String(!open));
    orbBackdrop.setAttribute('aria-hidden', String(!open));

    if (!hasGSAP) {
      orbPanel.style.opacity = open ? '1' : '0';
      orbPanel.style.visibility = open ? 'visible' : 'hidden';
      orbPanel.style.pointerEvents = open ? 'auto' : 'none';
      orbBackdrop.style.opacity = open ? '1' : '0';
      orbBackdrop.style.visibility = open ? 'visible' : 'hidden';
      orbBackdrop.style.pointerEvents = open ? 'auto' : 'none';
      return;
    }

    gsap.killTweensOf([orbBackdrop, orbPanel, orbLinks]);

    if (open) {
      orbBackdrop.style.pointerEvents = 'auto';
      orbPanel.style.pointerEvents = 'auto';
      gsap.to(orbBackdrop, { autoAlpha: 1, duration: 0.35, ease: 'power2.out' });
      gsap.fromTo(
        orbPanel,
        { autoAlpha: 0, scale: 0.96, y: -16 },
        { autoAlpha: 1, scale: 1, y: 0, duration: 0.5, ease: 'expo.out' }
      );
      gsap.fromTo(
        orbLinks,
        { y: 14, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.45, stagger: 0.05, ease: 'power3.out', delay: 0.08 }
      );
    } else {
      orbBackdrop.style.pointerEvents = 'none';
      orbPanel.style.pointerEvents = 'none';
      gsap.to(orbBackdrop, { autoAlpha: 0, duration: 0.3, ease: 'power2.inOut' });
      gsap.to(orbPanel, { autoAlpha: 0, scale: 0.88, y: -10, duration: 0.32, ease: 'power3.inOut' });
    }
  }

  // Tela "de verdade" para o próximo passo: considera um destino já na fila
  function effectiveScreenId() {
    if (!pendingNav) return currentScreenId;
    const mapped = HASH_ALIASES[pendingNav[0]] || pendingNav[0];
    return VALID_SCREENS.includes(mapped) ? mapped : 'inicio';
  }

  function navigateTo(rawId, updateHash = true, instant = false) {
    const mapped = HASH_ALIASES[rawId] || rawId;
    const targetId = VALID_SCREENS.includes(mapped) ? mapped : 'inicio';

    if (!VALID_SCREENS.includes(mapped) && !updateHash && window.location.hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    if (targetId === currentScreenId && !instant) {
      pendingNav = null;
      setOrbState(false);
      return;
    }

    // Transição em andamento: guarda só o último destino e executa quando terminar
    if (isTransitioning && !instant) {
      pendingNav = [rawId, updateHash];
      setOrbState(false);
      return;
    }

    const prevScreen = screensMap[currentScreenId];
    const nextScreen = screensMap[targetId];
    if (!nextScreen) return;

    currentScreenId = targetId;
    body.setAttribute('data-active', targetId);

    islandLinks.forEach((link) => {
      const on = link.dataset.section === targetId;
      link.classList.toggle('is-current', on);
      if (on) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    orbLinks.forEach((link) => {
      const on = link.dataset.section === targetId;
      link.classList.toggle('is-current', on);
      if (on) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    const label = nextScreen.getAttribute('aria-label');
    if (label) {
      document.title = targetId === 'inicio' ? BASE_TITLE : `${label} | ${BASE_TITLE}`;
      if (!instant && srAnnouncer) srAnnouncer.textContent = label;
    }

    updateNavIndicator(targetId);
    updateCounter(targetId);

    if (webglBgController) webglBgController.setActive(targetId === 'inicio');
    if (book3DController) book3DController.setActive(targetId === 'obra');

    if (updateHash) {
      const nextHash = targetId === 'inicio' ? '' : `#${targetId}`;
      if (window.location.hash !== nextHash) {
        history.pushState(null, '', nextHash || window.location.pathname);
      }
    }

    setOrbState(false);

    if (instant || !hasGSAP || prefersReducedMotion || !prevScreen || prevScreen === nextScreen) {
      Object.values(screensMap).forEach((s) => {
        const active = s === nextScreen;
        s.classList.toggle('is-active', active);
        if (hasGSAP) {
          gsap.set(s, {
            autoAlpha: active ? 1 : 0,
            pointerEvents: active ? 'auto' : 'none',
            clearProps: 'scale,filter'
          });
        }
      });
      if (window.innerWidth < 900) nextScreen.scrollTop = 0;
      if (!instant) animateScreenIn(nextScreen);
      return;
    }

    isTransitioning = true;

    gsap.killTweensOf([prevScreen, nextScreen]);

    prevScreen.style.pointerEvents = 'none';
    nextScreen.style.pointerEvents = 'auto';
    nextScreen.classList.add('is-active');
    if (window.innerWidth < 900) nextScreen.scrollTop = 0;

    // Transição Cinematográfica de "Profundidade de Lente" (Zero Flicker)
    const tl = gsap.timeline({
      onComplete: () => {
        // Garante que só a tela de destino fique visível, aconteça o que acontecer
        Object.values(screensMap).forEach((s) => {
          if (s === nextScreen) return;
          s.classList.remove('is-active');
          gsap.set(s, { autoAlpha: 0, pointerEvents: 'none', clearProps: 'scale,filter' });
        });
        gsap.set(nextScreen, { clearProps: 'scale,filter' });
        isTransitioning = false;
        if (pendingNav) {
          const [nextId, nextHash] = pendingNav;
          pendingNav = null;
          navigateTo(nextId, nextHash);
        }
      }
    });

    tl.to(
      prevScreen,
      {
        scale: 0.96,
        autoAlpha: 0,
        filter: 'blur(8px)',
        duration: 0.38,
        ease: 'power3.inOut'
      },
      0
    ).fromTo(
      nextScreen,
      {
        scale: 1.03,
        autoAlpha: 0,
        filter: 'blur(8px)'
      },
      {
        scale: 1,
        autoAlpha: 1,
        filter: 'blur(0px)',
        duration: 0.55,
        ease: 'expo.out',
        onStart: () => {
          animateScreenIn(nextScreen);
        }
      },
      '-=0.15'
    );
  }

  /* ========================================================================
     5. INTERAÇÕES DESKTOP VIA GSAP QUICKTO (MAGNÉTICO, PARALLAX, REVISTAS 3D)
     ======================================================================== */

  function initDesktopInteractions() {
    if (!isFinePointer || prefersReducedMotion || !hasGSAP) return;

    // Botões Pílula Magnéticos (máx 6px)
    document.querySelectorAll('.magnetic-btn').forEach((btn) => {
      const xTo = gsap.quickTo(btn, 'x', { duration: 0.45, ease: 'power3.out' });
      const yTo = gsap.quickTo(btn, 'y', { duration: 0.45, ease: 'power3.out' });

      btn.addEventListener('mousemove', (e) => {
        const rect = btn.getBoundingClientRect();
        const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
        const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
        xTo(Math.max(-6, Math.min(6, relX * 6)));
        yTo(Math.max(-6, Math.min(6, relY * 6)));
      });

      btn.addEventListener('mouseleave', () => {
        xTo(0);
        yTo(0);
      });
    });

    // Leve Parallax no Retrato da Capa
    const heroFrame = document.getElementById('hero-parallax');
    if (heroFrame) {
      const hxTo = gsap.quickTo(heroFrame, 'x', { duration: 0.7, ease: 'power3.out' });
      const hyTo = gsap.quickTo(heroFrame, 'y', { duration: 0.7, ease: 'power3.out' });

      window.addEventListener('mousemove', (e) => {
        if (currentScreenId !== 'inicio') return;
        const nx = (e.clientX / window.innerWidth - 0.5) * 2;
        const ny = (e.clientY / window.innerHeight - 0.5) * 2;
        hxTo(nx * -10);
        hyTo(ny * -8);
      });
    }

    // Parallax 3D nas Capas de Revista (#midia) com gsap.quickTo
    document.querySelectorAll('.tilt-magazine').forEach((card) => {
      const rxTo = gsap.quickTo(card, 'rotationX', { duration: 0.5, ease: 'power3.out' });
      const ryTo = gsap.quickTo(card, 'rotationY', { duration: 0.5, ease: 'power3.out' });

      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width;
        const py = (e.clientY - rect.top) / rect.height;
        card.classList.add('is-tilting');
        ryTo((px - 0.5) * 16);
        rxTo((0.5 - py) * 16);
        card.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
        card.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
      });

      card.addEventListener('mouseleave', () => {
        card.classList.remove('is-tilting');
        rxTo(0);
        ryTo(0);
      });
    });

    // Foco de Lente de Cinema + Número Gigante com Parallax (#atuacao)
    const practiceGrid = document.getElementById('practice-grid');
    const bgNum = document.getElementById('atuacao-bg-num');
    const atuacaoScreen = document.getElementById('screen-atuacao');

    if (practiceGrid && bgNum && atuacaoScreen) {
      const practiceItems = practiceGrid.querySelectorAll('.practice-item');
      const numXTo = gsap.quickTo(bgNum, 'x', { duration: 0.75, ease: 'power3.out' });
      const numYTo = gsap.quickTo(bgNum, 'y', { duration: 0.75, ease: 'power3.out' });

      const getTargetOpacity = () =>
        window.matchMedia('(prefers-color-scheme: dark)').matches ? 0.055 : 0.04;

      atuacaoScreen.addEventListener('mousemove', (e) => {
        if (currentScreenId !== 'atuacao') return;
        const nx = (e.clientX / window.innerWidth - 0.5) * 2;
        const ny = (e.clientY / window.innerHeight - 0.5) * 2;
        numXTo(nx * 28);
        numYTo(ny * 28);
      });

      practiceItems.forEach((item) => {
        item.addEventListener('mouseenter', () => {
          practiceGrid.classList.add('has-focus');
          practiceItems.forEach((el) => el.classList.toggle('is-focused', el === item));

          const nextNum = item.dataset.num || '01';
          bgNum.textContent = nextNum;
          gsap.fromTo(
            bgNum,
            { yPercent: 10, opacity: 0 },
            { yPercent: 0, opacity: getTargetOpacity(), duration: 0.45, ease: 'power3.out', overwrite: 'auto' }
          );
        });
      });

      practiceGrid.addEventListener('mouseleave', () => {
        practiceGrid.classList.remove('has-focus');
        practiceItems.forEach((el) => el.classList.remove('is-focused'));
        gsap.to(bgNum, { opacity: 0, duration: 0.4, ease: 'power2.out', overwrite: 'auto' });
      });
    }
  }

  /* ========================================================================
     6. PRELOADER 3D: PARTÍCULAS MAGNÉTICAS FORMANDO O MONOGRAMA "M" (~2.6s)
     ======================================================================== */

  function sampleMonogramPoints(targetCount) {
    const c = document.createElement('canvas');
    const w = 320;
    const h = 280;
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');

    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;

    // Haste esquerda, vértice clássico do M e haste direita
    ctx.beginPath();
    ctx.moveTo(76, 224);
    ctx.lineTo(76, 56);
    ctx.lineTo(158, 162);
    ctx.lineTo(234, 56);
    ctx.lineTo(234, 224);
    ctx.stroke();

    // Perna diagonal alongada em curva orgânica suave cruzando por baixo
    ctx.beginPath();
    ctx.moveTo(76, 56);
    ctx.bezierCurveTo(116, 118, 162, 188, 212, 222);
    ctx.bezierCurveTo(236, 238, 258, 242, 276, 238);
    ctx.stroke();

    const imgData = ctx.getImageData(0, 0, w, h).data;
    const candidates = [];

    const isPortrait = window.innerWidth < 768 || window.innerHeight > window.innerWidth;
    const yOffset = isPortrait ? 0.92 : 0.72;

    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const alpha = imgData[(y * w + x) * 4 + 3];
        if (alpha > 90) {
          candidates.push({
            x: (x - w * 0.5) / 138,
            y: -(y - h * 0.5) / 138 + yOffset
          });
        }
      }
    }

    const result = new Float32Array(targetCount * 3);
    for (let i = 0; i < targetCount; i++) {
      const pt = candidates[Math.floor(Math.random() * candidates.length)] || { x: 0, y: 0 };
      result[i * 3] = pt.x + (Math.random() - 0.5) * 0.018;
      result[i * 3 + 1] = pt.y + (Math.random() - 0.5) * 0.018;
      result[i * 3 + 2] = (Math.random() - 0.5) * 0.03;
    }
    return result;
  }

  function runPreloader(initialScreenId) {
    const preloader = document.getElementById('intro-preloader');
    const canvas = document.getElementById('intro-canvas');
    const typoEl = document.getElementById('intro-typography');
    const nameEl = document.getElementById('preloader-name');
    const lineEl = document.getElementById('preloader-line');
    const subEl = document.getElementById('preloader-sub');

    if (!preloader) {
      animateScreenIn(screensMap[currentScreenId]);
      return;
    }

    // A abertura completa só aparece na primeira visita da sessão; depois, só um fade rápido
    let seenIntro = false;
    try {
      seenIntro = sessionStorage.getItem('mc_intro_seen') === '1';
    } catch (_) {}

    // Respeita prefers-reduced-motion: fade rápido de 0.4s sem cena 3D
    if (prefersReducedMotion || seenIntro || !hasGSAP || !hasTHREE || !canvas) {
      if (hasGSAP) {
        gsap.to(preloader, {
          opacity: 0,
          duration: 0.4,
          ease: 'power2.out',
          onComplete: () => {
            preloader.remove();
            animateScreenIn(screensMap[currentScreenId]);
          }
        });
      } else {
        preloader.remove();
        animateScreenIn(screensMap[currentScreenId]);
      }
      return;
    }

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      preloader.remove();
      animateScreenIn(screensMap[currentScreenId]);
      return;
    }

    const dpr = Math.min(window.devicePixelRatio, 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);

    const scene = new THREE.Scene();
    const isPortrait = window.innerWidth < 768 || window.innerHeight > window.innerWidth;
    const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 0, isPortrait ? 7.8 : 5.2);

    const count = window.innerWidth < 768 ? 900 : 1800;

    const targetPositions = sampleMonogramPoints(count);
    const startPositions = new Float32Array(count * 3);
    const randoms = new Float32Array(count);

    // Distribuição inicial em nebulosa/vórtice 3D amplo
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 1.6 + Math.random() * 5.2;
      startPositions[i * 3] = Math.cos(angle) * radius;
      startPositions[i * 3 + 1] = Math.sin(angle) * radius * 0.72 + (Math.random() - 0.5) * 1.4;
      startPositions[i * 3 + 2] = (Math.random() - 0.5) * 9.0;
      randoms[i] = Math.random();
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(targetPositions, 3));
    geometry.setAttribute('aStartPos', new THREE.BufferAttribute(startPositions, 3));
    geometry.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 1));

    const uniforms = {
      uMorph: { value: 0.0 },
      uWarp: { value: 0.0 },
      uTime: { value: 0.0 },
      uPixelRatio: { value: dpr }
    };

    const vertexShader = `
      attribute vec3 aStartPos;
      attribute float aRandom;
      uniform float uMorph;
      uniform float uWarp;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vRandom;
      varying float vAlpha;

      void main() {
        vRandom = aRandom;

        // Atraso sutil individual por partícula
        float localMorph = clamp((uMorph - aRandom * 0.18) / 0.82, 0.0, 1.0);
        float easeMorph = localMorph * localMorph * (3.0 - 2.0 * localMorph);

        // Movimento espiral suave no vórtice 3D
        float swirl = (1.0 - easeMorph) * (2.6 + aRandom * 1.8);
        float cs = cos(swirl);
        float sn = sin(swirl);
        vec3 startRot = vec3(
          aStartPos.x * cs - aStartPos.y * sn,
          aStartPos.x * sn + aStartPos.y * cs,
          aStartPos.z
        );

        vec3 pos = mix(startRot, position, easeMorph);

        // Micro-respiração sutil quando formado
        pos.z += sin(uTime * 2.0 + aRandom * 6.28) * 0.025 * easeMorph;

        // Fase 3: Dobra espacial / mergulho na direção da câmera
        vec2 dir = normalize(pos.xy + vec2(0.0001));
        pos.xy += dir * uWarp * (2.4 + aRandom * 3.8);
        pos.z += uWarp * (5.5 + aRandom * 5.0);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float baseSize = mix(11.0, 17.5, aRandom) * uPixelRatio;
        gl_PointSize = baseSize * (1.0 / max(1.0, -mvPosition.z)) * (1.0 + uWarp * 0.8);

        vAlpha = smoothstep(0.0, 0.18, uMorph + 0.15) * (1.0 - uWarp * 0.92);
      }
    `;

    const fragmentShader = `
      precision mediump float;
      varying float vRandom;
      varying float vAlpha;

      void main() {
        float dist = length(gl_PointCoord - vec2(0.5));
        if (dist > 0.5) discard;

        // Núcleo branco-prata (#EEF2F8) + halo suave azul-gelo (#6B8BB8)
        float core = smoothstep(0.32, 0.0, dist);
        float halo = smoothstep(0.5, 0.08, dist);

        vec3 colCore = vec3(0.933, 0.949, 0.973);
        vec3 colHalo = vec3(0.420, 0.545, 0.722);
        vec3 color = mix(colHalo, colCore, core);

        float alpha = (halo * 0.65 + core * 0.35) * (0.7 + vRandom * 0.3) * vAlpha;
        gl_FragColor = vec4(color, alpha);
      }
    `;

    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    let rafId = null;
    let isAlive = true;
    const clock = new THREE.Clock();

    function onResize() {
      if (!isAlive) return;
      renderer.setSize(window.innerWidth, window.innerHeight);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', onResize);

    function renderLoop() {
      if (!isAlive) return;
      rafId = requestAnimationFrame(renderLoop);
      uniforms.uTime.value += clock.getDelta();
      renderer.render(scene, camera);
    }
    renderLoop();

    // Estado inicial da tipografia
    gsap.set(nameEl, { yPercent: 110, opacity: 0 });
    gsap.set(subEl, { yPercent: -110, opacity: 0 });
    gsap.set(lineEl, { scaleX: 0 });

    // Coreografia GSAP Timeline (~4.2s)
    const tl = gsap.timeline({
      onComplete: () => {
        isAlive = false;
        if (rafId) cancelAnimationFrame(rafId);
        window.removeEventListener('resize', onResize);
        try { sessionStorage.setItem('mc_intro_seen', '1'); } catch (_) {}
        geometry.dispose();
        material.dispose();
        renderer.dispose();
        preloader.remove();
      }
    });

    // Toque, clique ou tecla pulam a abertura (acelera a timeline até o fim)
    const skipIntro = () => {
      tl.timeScale(8);
      window.removeEventListener('keydown', skipOnKey);
    };
    const skipOnKey = (e) => {
      if (['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return;
      skipIntro();
    };
    preloader.addEventListener('pointerdown', skipIntro, { once: true });
    window.addEventListener('keydown', skipOnKey);

    // Rede de segurança: se algo travar, a abertura nunca prende o site
    setTimeout(() => {
      if (!preloader.isConnected) return;
      tl.progress(1);
      if (preloader.isConnected) preloader.remove();
    }, 9000);

    // Fase 1 (0.0s - 1.9s): Convergência magnética lenta e com peso formando o "M"
    tl.to(
      uniforms.uMorph,
      {
        value: 1.0,
        duration: 1.9,
        ease: 'power2.inOut'
      },
      0.0
    )

      // Fase 2 (1.5s - 2.6s): Linha horizontal expande + MARCUS COSTA e subtítulo surgem
      .to(
        lineEl,
        {
          scaleX: 1,
          duration: 0.9,
          ease: 'expo.out'
        },
        1.5
      )
      .to(
        nameEl,
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.85,
          ease: 'power4.out'
        },
        1.62
      )
      .to(
        subEl,
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.85,
          ease: 'power4.out'
        },
        1.75
      )

      // Pausa dramática (2.6s - 3.3s): monograma 3D flutuando sutilmente e legível (~0.7s)

      // Fase 3 (3.3s - 4.2s): Mergulho suave da câmera + Warp das partículas + Dissolve limpo
      .to(
        camera.position,
        {
          z: 1.4,
          duration: 0.9,
          ease: 'power3.in'
        },
        3.3
      )
      .to(
        uniforms.uWarp,
        {
          value: 1.0,
          duration: 0.9,
          ease: 'power2.in'
        },
        3.3
      )
      .to(
        typoEl,
        {
          opacity: 0,
          y: -14,
          duration: 0.48,
          ease: 'power2.in'
        },
        3.3
      )
      .to(
        preloader,
        {
          opacity: 0,
          duration: 0.65,
          ease: 'power2.inOut',
          onStart: () => {
            animateScreenIn(screensMap[currentScreenId]);
          }
        },
        3.55
      );
  }

  /* ========================================================================
     INICIALIZAÇÃO
     ======================================================================== */

  navTriggers.forEach((trigger) => {
    trigger.addEventListener('click', (e) => {
      const target = trigger.dataset.section || trigger.dataset.target;
      if (target) {
        if (trigger.tagName === 'A') e.preventDefault();
        navigateTo(target, true);
      }
    });
  });

  if (counterBtn) {
    counterBtn.addEventListener('click', () => {
      const nextIndex = (VALID_SCREENS.indexOf(effectiveScreenId()) + 1) % VALID_SCREENS.length;
      navigateTo(VALID_SCREENS[nextIndex], true);
    });
  }

  if (orbMenuBtn) {
    orbMenuBtn.addEventListener('click', () => {
      setOrbState(!isOrbOpen);
    });
  }

  if (orbBackdrop) {
    orbBackdrop.addEventListener('click', () => {
      if (isOrbOpen) setOrbState(false);
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOrbOpen) {
      setOrbState(false);
      if (orbMenuBtn) orbMenuBtn.focus({ preventScroll: true });
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (isOrbOpen) return;

    const currentIndex = VALID_SCREENS.indexOf(effectiveScreenId());
    if (event.key === 'ArrowRight') {
      navigateTo(VALID_SCREENS[(currentIndex + 1) % VALID_SCREENS.length], true);
    } else if (event.key === 'ArrowLeft') {
      navigateTo(VALID_SCREENS[(currentIndex - 1 + VALID_SCREENS.length) % VALID_SCREENS.length], true);
    }
  });

  window.addEventListener('hashchange', () => {
    const hash = window.location.hash.replace('#', '').trim();
    navigateTo(hash || 'inicio', false);
  });

  window.addEventListener('resize', () => updateNavIndicator(currentScreenId));

  // Anunciador para leitores de tela e economia de bateria com a aba escondida
  const srAnnouncer = document.createElement('div');
  srAnnouncer.setAttribute('aria-live', 'polite');
  srAnnouncer.setAttribute('role', 'status');
  srAnnouncer.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
  document.body.appendChild(srAnnouncer);

  const counterTotal = document.querySelector('.counter-total');
  if (counterTotal) counterTotal.textContent = String(VALID_SCREENS.length).padStart(2, '0');

  document.addEventListener('visibilitychange', () => {
    const visible = !document.hidden;
    if (webglBgController) webglBgController.setActive(visible && currentScreenId === 'inicio');
    if (book3DController) book3DController.setActive(visible && currentScreenId === 'obra');
  });

  // Boot
  webglBgController = initWebGLBackground();
  book3DController = initBook3D();
  initDesktopInteractions();

  const initialHash = window.location.hash.replace('#', '').trim();
  const initialId = VALID_SCREENS.includes(HASH_ALIASES[initialHash] || initialHash)
    ? (HASH_ALIASES[initialHash] || initialHash)
    : 'inicio';

  if (initialHash === 'inicio') history.replaceState(null, '', window.location.pathname + window.location.search);
  navigateTo(initialId, false, true);
  runPreloader(initialId);
})();
