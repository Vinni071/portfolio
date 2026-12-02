/* =========================================================
   Vinicius Rodrigues — Portfolio
   Céu pixelado, globo com zoom, colagem, selos e afins.
   ========================================================= */
(() => {
    'use strict';

    const root = document.documentElement;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) root.classList.add('reduce-motion');

    /* ---------- Utilidades ---------- */
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    const smooth = (a, b, v) => {
        const t = clamp((v - a) / (b - a));
        return t * t * (3 - 2 * t);
    };
    const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const getDpr = () => Math.min(window.devicePixelRatio || 1, 2);
    let vw = window.innerWidth;
    let vh = window.innerHeight;

    /* ---------- Ruído (value noise 3D + fbm) ---------- */
    const hash = (x, y, z) => {
        let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        h ^= h >>> 16;
        return (h >>> 0) / 4294967296;
    };

    function noise3(x, y, z) {
        const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
        const xf = x - xi, yf = y - yi, zf = z - zi;
        const u = xf * xf * (3 - 2 * xf);
        const v = yf * yf * (3 - 2 * yf);
        const w = zf * zf * (3 - 2 * zf);
        const c000 = hash(xi, yi, zi), c100 = hash(xi + 1, yi, zi);
        const c010 = hash(xi, yi + 1, zi), c110 = hash(xi + 1, yi + 1, zi);
        const c001 = hash(xi, yi, zi + 1), c101 = hash(xi + 1, yi, zi + 1);
        const c011 = hash(xi, yi + 1, zi + 1), c111 = hash(xi + 1, yi + 1, zi + 1);
        const x00 = c000 + (c100 - c000) * u, x10 = c010 + (c110 - c010) * u;
        const x01 = c001 + (c101 - c001) * u, x11 = c011 + (c111 - c011) * u;
        const y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
        return y0 + (y1 - y0) * w;
    }

    function fbm(x, y, z, oct = 4) {
        let sum = 0, amp = 0.5, freq = 1, norm = 0;
        for (let i = 0; i < oct; i++) {
            sum += amp * noise3(x * freq, y * freq, z * freq);
            norm += amp;
            amp *= 0.5;
            freq *= 2.03;
        }
        return sum / norm;
    }

    /* ---------- Canvas pixelado com 5 níveis de dithering ---------- */
    const SKY = '#00a6ff';
    const SKY2 = '#80cfff';
    const WHITE = '#ffffff';

    function checker(ctx, a, b, unit) {
        const c = document.createElement('canvas');
        c.width = c.height = unit * 2;
        const g = c.getContext('2d');
        g.fillStyle = a;
        g.fillRect(0, 0, unit * 2, unit * 2);
        g.fillStyle = b;
        g.fillRect(0, 0, unit, unit);
        g.fillRect(unit, unit, unit, unit);
        return ctx.createPattern(c, 'repeat');
    }

    function makePalette(ctx, dpr, colors = [SKY, SKY2, WHITE]) {
        const unit = Math.max(1, Math.round(1.5 * dpr));
        return [
            colors[0],
            checker(ctx, colors[0], colors[1], unit),
            colors[1],
            checker(ctx, colors[1], colors[2], unit),
            colors[2]
        ];
    }

    class PixelCanvas {
        constructor(canvas, colors) {
            this.c = canvas;
            this.ctx = canvas.getContext('2d');
            this.colors = colors;
            this.visible = false;
            this.resize();
        }

        resize() {
            const r = this.c.getBoundingClientRect();
            const dpr = getDpr();
            const w = Math.max(1, Math.round(r.width * dpr));
            const h = Math.max(1, Math.round(r.height * dpr));
            if (w !== this.c.width || h !== this.c.height) {
                this.c.width = w;
                this.c.height = h;
            }
            this.w = r.width;
            this.h = r.height;
            this.dpr = dpr;
            this.pal = makePalette(this.ctx, dpr, this.colors);
        }
    }

    /**
     * Pinta células quadradas (tamanho cs, em px do dispositivo) cobrindo [x0,x1]x[y0,y1].
     * A grade é ancorada em (ax, ay). sampler(i, j) devolve o nível 0–4 ou -1 (não pinta).
     * Células vizinhas do mesmo nível viram um único retângulo.
     */
    function drawCells(ctx, pal, x0, y0, x1, y1, cs, ax, ay, sampler) {
        const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D()];
        const iStart = Math.floor((x0 - ax) / cs);
        const iEnd = Math.ceil((x1 - ax) / cs);
        const jStart = Math.floor((y0 - ay) / cs);
        const jEnd = Math.ceil((y1 - ay) / cs);
        for (let j = jStart; j < jEnd; j++) {
            const y = ay + j * cs;
            let run = -2;
            let runStart = iStart;
            for (let i = iStart; i <= iEnd; i++) {
                const L = i < iEnd ? sampler(i, j) : -2;
                if (L !== run) {
                    if (run >= 0) paths[run].rect(ax + runStart * cs, y, (i - runStart) * cs, cs);
                    run = L;
                    runStart = i;
                }
            }
        }
        for (let k = 0; k < 5; k++) {
            ctx.fillStyle = pal[k];
            ctx.fill(paths[k]);
        }
    }

    const skyLevel = (v) => (v < 0.44 ? 0 : v < 0.48 ? 1 : v < 0.535 ? 2 : v < 0.575 ? 3 : 4);

    /* ---------- Visibilidade de elementos animados ---------- */
    const visibility = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
            const obj = e.target.__anim;
            if (obj) obj.visible = e.isIntersecting;
        });
    }, { rootMargin: '120px 0px' });

    function watch(el, obj) {
        el.__anim = obj;
        visibility.observe(el);
    }

    /* =========================================================
       HERO — céu que encolhe para dentro do título
       ========================================================= */
    const hero = document.querySelector('.hero');
    const heroSticky = document.querySelector('.hero__sticky');
    const heroSlot = document.querySelector('.hero__slot');
    const heroHint = document.querySelector('.hero__hint');
    const wordsA = [...document.querySelectorAll('.hero__line--a .w')];
    const wordsB = [...document.querySelectorAll('.hero__line--b .w')];
    const heroSky = new PixelCanvas(document.querySelector('.hero__sky'));
    watch(heroSticky, heroSky);
    let slotRect = { x: 0, y: 0, w: 60, h: 60 };
    let heroP = reduceMotion ? 1 : 0;
    let heroWordsP = -1;

    function measureHero() {
        heroSky.resize();
        const s = heroSticky.getBoundingClientRect();
        const r = heroSlot.getBoundingClientRect();
        slotRect = { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height };
        heroWordsP = -1;
    }

    function setWords(words, k, dir) {
        const n = words.length;
        const stagger = 0.18;
        words.forEach((w, i) => {
            const o = clamp(k * (1 + (n - 1) * stagger) - i * stagger);
            w.style.opacity = o.toFixed(3);
            w.style.transform = o >= 1 ? 'none' : `translate3d(0, ${((1 - o) * dir * 0.22).toFixed(3)}em, 0)`;
            w.style.filter = o >= 1 || o <= 0 ? 'none' : `blur(${((1 - o) * 10).toFixed(1)}px)`;
        });
    }

    function renderHero(time) {
        const p = heroP;
        const e = easeInOut(clamp((p - 0.04) / 0.58));
        const W = heroSky.w, H = heroSky.h, d = heroSky.dpr, ctx = heroSky.ctx;

        const R = {
            x: lerp(0, slotRect.x, e),
            y: lerp(0, slotRect.y, e),
            w: lerp(W, slotRect.w, e),
            h: lerp(H, slotRect.h, e)
        };
        const radius = lerp(0, Math.min(8, slotRect.w * 0.08), e);
        const baseCell = clamp(W / 82, 11, 20);
        const cellCss = lerp(baseCell, Math.max(3, slotRect.w / 10), e);
        const cs = Math.max(2, Math.round(cellCss * d));

        ctx.clearRect(0, 0, heroSky.c.width, heroSky.c.height);
        ctx.save();
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(R.x * d, R.y * d, R.w * d, R.h * d, radius * d);
        else ctx.rect(R.x * d, R.y * d, R.w * d, R.h * d);
        ctx.clip();

        const ax = Math.round((R.x + R.w / 2) * d);
        const ay = Math.round((R.y + R.h / 2) * d);
        const span = lerp(W, slotRect.w * 2.6, e) * d;
        const F = 6.5;
        const t = time / 1000;
        const ox = t * 0.045 + 3.1;
        const oy = 7.7;
        const oz = t * 0.035;
        const clearing = 1 - e;
        const cx = W / 2, cy = H * 0.47;
        const rx2 = W * W * 0.12, ry2 = H * H * 0.11;

        drawCells(ctx, heroSky.pal, R.x * d, R.y * d, (R.x + R.w) * d, (R.y + R.h) * d, cs, ax, ay, (i, j) => {
            const px = (i + 0.5) * cs;
            const py = (j + 0.5) * cs;
            let v = fbm((px / span) * F + ox, (py / span) * F + oy, oz, 4);
            if (clearing > 0.002) {
                const ex = (ax + px) / d - cx;
                const ey = (ay + py) / d - cy;
                const q = (ex * ex) / rx2 + (ey * ey) / ry2;
                v += clearing * 0.5 * (1 - smooth(0.3, 1.25, q));
            }
            return skyLevel(v);
        });
        ctx.restore();
    }

    function updateHeroScroll() {
        if (!reduceMotion) {
            const r = hero.getBoundingClientRect();
            heroP = clamp(-r.top / Math.max(1, r.height - vh));
        }
        if (heroP === heroWordsP) return;
        heroWordsP = heroP;
        setWords(wordsA, 1 - smooth(0.0, 0.3, heroP), -1);
        setWords(wordsB, smooth(0.5, 0.86, heroP), 1);
        if (heroHint) heroHint.style.opacity = String(1 - smooth(0, 0.08, heroP));
    }

    /* =========================================================
       Céus menores (capa do projeto e card de contato)
       ========================================================= */
    const smallSkies = [...document.querySelectorAll('[data-sky]')].map((canvas) => {
        const sky = new PixelCanvas(canvas);
        sky.kind = canvas.dataset.sky;
        sky.seed = Math.random() * 50;
        watch(canvas, sky);
        return sky;
    });

    function renderSmallSky(sky, time) {
        const { ctx, dpr: d } = sky;
        const W = sky.w, H = sky.h;
        const cs = Math.max(2, Math.round(clamp(W / 46, 10, 18) * d));
        const t = time / 1000;
        const span = Math.max(W, 1) * d;
        const F = sky.kind === 'contact' ? 5 : 4;
        const contact = sky.kind === 'contact';
        ctx.clearRect(0, 0, sky.c.width, sky.c.height);
        drawCells(ctx, sky.pal, 0, 0, sky.c.width, sky.c.height, cs, 0, 0, (i, j) => {
            const px = (i + 0.5) * cs;
            const py = (j + 0.5) * cs;
            let v = fbm((px / span) * F + t * 0.04 + sky.seed, (py / span) * F + sky.seed, t * 0.03, 4);
            if (contact) {
                const ex = px / d - W / 2;
                const ey = py / d - H / 2;
                const q = (ex * ex) / (W * W * 0.14) + (ey * ey) / (H * H * 0.13);
                v += 0.5 * (1 - smooth(0.3, 1.2, q));
            } else {
                v -= 0.04;
            }
            return skyLevel(v);
        });
    }

    /* =========================================================
       SOBRE — globo pixelado com zoom
       ========================================================= */
    const aboutTrack = document.querySelector('.about__track');
    const aboutSticky = document.querySelector('.about__sticky');
    const aboutContent = document.querySelector('.about__content');
    const pin = document.querySelector('.globe-pin');
    const globe = new PixelCanvas(document.querySelector('.about__globe'));
    watch(aboutSticky, globe);
    let aboutP = reduceMotion ? 1 : 0;
    let lastGlobeDraw = 0;
    let lastGlobeP = -1;
    let aboutIn = -1;
    let globeSpin = 0;
    let globeLastTime = 0;

    // Escolhe um deslocamento de textura em que o pino caia sobre "terra"
    const Fg = 3.1;
    const gOff = [11.3, 4.7, 8.1];
    for (let k = 0; k < 400; k++) {
        const o = [10 + k * 1.37, 4 + k * 0.71, 8 + k * 0.53];
        const v = fbm(o[0], o[1], Fg + o[2], 5);
        if (v > 0.575 && v < 0.6) {
            gOff[0] = o[0]; gOff[1] = o[1]; gOff[2] = o[2];
            break;
        }
    }

    const globeLevel = (v) => (v < 0.47 ? 0 : v < 0.505 ? 1 : v < 0.535 ? 2 : v < 0.565 ? 3 : 4);

    function globeState(p, time) {
        const W = globe.w, H = globe.h;
        const D = Math.hypot(W, H);
        const mobile = W < 700;
        const Rs = mobile ? Math.min(W * 0.3, H * 0.16) : Math.min(W, H) * 0.24;
        const cyS = mobile ? H * 0.21 : H * 0.34;
        const R0 = Math.max(W * 1.05, H * 1.2);
        const Rbig = D * 1.7;
        let R, cy;
        if (p < 0.36) {
            const e = easeInOut(clamp(p / 0.36));
            R = Math.exp(lerp(Math.log(R0), Math.log(Rbig), e));
            cy = lerp(H * 0.42 + R0, H / 2, e);
        } else if (p < 0.46) {
            R = Rbig;
            cy = H / 2;
        } else {
            const e = easeInOut(clamp((p - 0.46) / 0.36));
            R = Math.exp(lerp(Math.log(Rbig), Math.log(Rs), e));
            cy = lerp(H / 2, cyS, e);
        }
        // a rotação contínua é acumulada por frame e escala com o zoom
        const dt = globeLastTime ? Math.min(0.1, (time - globeLastTime) / 1000) : 0;
        globeLastTime = time;
        globeSpin += dt * 0.14 * (Rs / R);
        const theta = 0.7 * smooth(0.5, 1, p) + globeSpin;
        const phi = 0.38 * smooth(0.5, 0.9, p);
        return { W, H, R, cx: W / 2, cy, theta, phi, blue: p >= 0.42 };
    }

    function renderGlobe(time) {
        const s = globeState(aboutP, time);
        const { ctx, dpr: d } = globe;
        const cw = globe.c.width, ch = globe.c.height;
        ctx.clearRect(0, 0, cw, ch);
        aboutSticky.classList.toggle('is-blue', s.blue);

        const cs = Math.max(2, Math.round((s.W < 700 ? 8 : 10) * d));
        const RD = s.R * d;
        const cxD = s.cx * d, cyD = s.cy * d;
        const ax = Math.round(cxD), ay = Math.round(cyD);
        const ct = Math.cos(s.theta), st = Math.sin(s.theta);
        const cp = Math.cos(s.phi), sp = Math.sin(s.phi);
        const inv = 1 / RD;
        const oct = s.R > Math.hypot(s.W, s.H) ? 5 : 4;

        const x0 = Math.max(0, cxD - RD), x1 = Math.min(cw, cxD + RD);
        const y0 = Math.max(0, cyD - RD), y1 = Math.min(ch, cyD + RD);
        if (x1 > x0 && y1 > y0) {
            drawCells(ctx, globe.pal, x0, y0, x1, y1, cs, ax, ay, (i, j) => {
                const nx = (i + 0.5) * cs * inv;
                const ny = (j + 0.5) * cs * inv;
                const d2 = nx * nx + ny * ny;
                if (d2 > 1) return -1;
                const nz = Math.sqrt(1 - d2);
                const y1_ = ny * cp - nz * sp;
                const z1 = ny * sp + nz * cp;
                const x2 = nx * ct + z1 * st;
                const z2 = -nx * st + z1 * ct;
                return globeLevel(fbm(x2 * Fg + gOff[0], y1_ * Fg + gOff[1], z2 * Fg + gOff[2], oct));
            });
        }

        // Pino em Curitiba: ponto (0,0,1) da textura levado de volta à tela
        const nx = -st;
        const z1 = ct;
        const ny = sp * z1;
        const nz = cp * z1;
        const px = s.cx + nx * s.R;
        const py = s.cy + ny * s.R;
        const show = nz > 0.08 && aboutP > 0.2 && px > -40 && px < s.W + 40 && py > -40 && py < s.H + 40;
        pin.classList.toggle('is-visible', show);
        pin.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
    }

    function updateAboutScroll() {
        if (!reduceMotion) {
            const r = aboutTrack.getBoundingClientRect();
            aboutP = clamp(-r.top / Math.max(1, r.height - vh));
        }
        const k = reduceMotion ? 1 : smooth(0.74, 0.94, aboutP);
        if (Math.abs(k - aboutIn) > 0.001) {
            aboutIn = k;
            aboutContent.style.setProperty('--in', k.toFixed(3));
            aboutContent.classList.toggle('is-hidden', k < 0.5);
        }
    }

    /* ---------- Faixa pixelada (azul → branco) ---------- */
    const seam = new PixelCanvas(document.querySelector('.seam'));
    watch(seam.c, seam);
    let lastSeamDraw = 0;

    function renderSeam(time) {
        const { ctx, dpr: d } = seam;
        const cs = Math.max(2, Math.round((seam.w < 700 ? 12 : 18) * d));
        const rows = Math.ceil(seam.c.height / cs);
        const t = time / 1000;
        ctx.clearRect(0, 0, seam.c.width, seam.c.height);
        drawCells(ctx, seam.pal, 0, 0, seam.c.width, seam.c.height, cs, 0, 0, (i, j) => {
            const yn = (j + 0.5) / rows;
            const v = yn * 1.2 - 0.12 + (fbm(i * 0.21 + t * 0.06, j * 0.33, t * 0.05, 3) - 0.5) * 0.95;
            return v < 0.36 ? 0 : v < 0.45 ? 1 : v < 0.54 ? 2 : v < 0.62 ? 3 : -1;
        });
    }

    /* =========================================================
       Loop principal
       ========================================================= */
    let lenis = null;
    if (!reduceMotion && typeof window.Lenis === 'function') {
        lenis = new window.Lenis({ lerp: 0.11, smoothWheel: true });
    }

    let staticDrawn = false;

    function frame(now) {
        if (lenis) lenis.raf(now);

        updateHeroScroll();
        updateAboutScroll();
        updateCollage();
        updateFooter();

        if (reduceMotion) {
            if (!staticDrawn) {
                renderHero(0);
                smallSkies.forEach((s) => renderSmallSky(s, 0));
                renderGlobe(0);
                renderSeam(0);
                staticDrawn = true;
            }
        } else {
            if (heroSky.visible) renderHero(now);
            smallSkies.forEach((s) => { if (s.visible) renderSmallSky(s, now); });
            if (globe.visible && (aboutP !== lastGlobeP || now - lastGlobeDraw > 33)) {
                renderGlobe(now);
                lastGlobeP = aboutP;
                lastGlobeDraw = now;
            }
            if (seam.visible && now - lastSeamDraw > 50) {
                renderSeam(now);
                lastSeamDraw = now;
            }
        }
        requestAnimationFrame(frame);
    }

    /* =========================================================
       Navegação
       ========================================================= */
    const nav = document.getElementById('nav');
    const menuBtn = document.querySelector('.nav__menu');
    const navLinks = [...document.querySelectorAll('.nav__links a')];

    function setMenu(open) {
        nav.classList.toggle('is-open', open);
        menuBtn.setAttribute('aria-expanded', String(open));
    }

    menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && nav.classList.contains('is-open')) {
            setMenu(false);
            menuBtn.focus();
        }
    });
    document.addEventListener('click', (e) => {
        if (nav.classList.contains('is-open') && !nav.contains(e.target)) setMenu(false);
    });

    // Rolagem suave para âncoras (com destino especial para o globo)
    function targetY(id) {
        if (id === '#top') return 0;
        const el = document.querySelector(id);
        if (!el) return null;
        if (id === '#sobre' && !reduceMotion) {
            const top = aboutTrack.getBoundingClientRect().top + window.scrollY;
            return top + (aboutTrack.offsetHeight - vh) * 0.97;
        }
        return el.getBoundingClientRect().top + window.scrollY - (id === '#conquistas' ? 90 : 0);
    }

    document.querySelectorAll('a[href^="#"]').forEach((a) => {
        a.addEventListener('click', (e) => {
            const id = a.getAttribute('href');
            if (id.length < 2) return;
            const y = targetY(id);
            if (y === null) return;
            e.preventDefault();
            setMenu(false);
            if (lenis) lenis.scrollTo(y, { duration: 1.4 });
            else window.scrollTo({ top: y, behavior: reduceMotion ? 'auto' : 'smooth' });
            if (id === '#conteudo') document.getElementById('conteudo').focus({ preventScroll: true });
        });
    });

    // Link ativo
    const sectionIds = navLinks.map((a) => a.getAttribute('href'));
    const sectionObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const id = '#' + entry.target.id;
            navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === id));
        });
    }, { rootMargin: '-45% 0px -54% 0px' });
    sectionIds.forEach((id) => {
        const el = document.querySelector(id);
        if (el) sectionObserver.observe(el);
    });

    /* =========================================================
       Reveal ao rolar
       ========================================================= */
    const revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add('is-in');
                revealObserver.unobserve(entry.target);
            }
        });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
    document.querySelectorAll('.reveal').forEach((el) => revealObserver.observe(el));

    /* =========================================================
       Contadores
       ========================================================= */
    const counters = [...document.querySelectorAll('[data-count]')];
    let counted = false;

    function runCounters() {
        if (counted) return;
        counted = true;
        counters.forEach((el) => {
            const target = Number(el.dataset.count);
            const suffix = el.dataset.suffix || '';
            if (reduceMotion) {
                el.textContent = target + suffix;
                return;
            }
            const start = performance.now();
            const dur = 1600;
            const tick = (now) => {
                const k = clamp((now - start) / dur);
                const eased = 1 - Math.pow(1 - k, 3);
                el.textContent = Math.round(target * eased) + suffix;
                if (k < 1) requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
        });
    }

    if (!reduceMotion) counters.forEach((el) => { el.textContent = '0' + (el.dataset.suffix || ''); });

    /* =========================================================
       Colagem — foco e paralaxe
       ========================================================= */
    const collage = document.querySelector('.collage');
    const photos = [...document.querySelectorAll('.ph')].map((el) => ({
        el,
        speed: parseFloat(getComputedStyle(el).getPropertyValue('--s')) || 0.1,
        base: 0,
        last: ''
    }));
    let collageActive = false;
    let collageDocTop = 0;
    const isMobileCollage = () => vw <= 760;

    function measureCollage() {
        collageDocTop = collage.getBoundingClientRect().top + window.scrollY;
        photos.forEach((p) => {
            p.base = collageDocTop + p.el.offsetTop + p.el.offsetHeight / 2;
        });
    }

    new IntersectionObserver((entries) => {
        collageActive = entries[0].isIntersecting;
    }, { rootMargin: '200px 0px' }).observe(collage);

    function updateCollage() {
        if (!collageActive || reduceMotion) return;
        const sy = window.scrollY;
        const mobile = isMobileCollage();
        photos.forEach((p) => {
            const c = p.base - sy - vh / 2;
            const k = clamp(Math.abs(c) / (vh * 0.72));
            const k2 = k * k;
            const py = mobile ? 0 : -c * p.speed;
            const key = `${py.toFixed(0)}|${k2.toFixed(2)}`;
            if (key === p.last) return;
            p.last = key;
            const st = p.el.style;
            st.setProperty('--py', `${py.toFixed(1)}px`);
            st.setProperty('--bl', `${(k2 * 12).toFixed(2)}px`);
            st.setProperty('--gs', (k2 * 0.9).toFixed(2));
            st.setProperty('--op', (1 - k2 * 0.45).toFixed(2));
            st.setProperty('--sc', (1 - k2 * 0.08).toFixed(3));
        });
    }

    /* =========================================================
       Selos — badges em pixel art
       ========================================================= */
    function hexToRgb(hex) {
        const h = hex.replace('#', '');
        return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }

    function pixelStamp(canvas) {
        const art = canvas.parentElement;
        const stamp = canvas.closest('.stamp');
        const styles = getComputedStyle(stamp);
        const c = styles.getPropertyValue('--c').trim() || SKY;
        const c2 = styles.getPropertyValue('--c2').trim() || SKY2;
        const img = new Image();
        img.src = canvas.dataset.pixelSrc;
        img.decode().then(() => {
            const G = 44;
            const S = 8;
            const inset = 7;
            const B = G - inset * 2;
            const off = document.createElement('canvas');
            off.width = off.height = B;
            const g = off.getContext('2d', { willReadFrequently: true });
            g.drawImage(img, 0, 0, B, B);
            let data;
            try {
                data = g.getImageData(0, 0, B, B).data;
            } catch (err) {
                art.classList.add('no-pixel');
                canvas.remove();
                return;
            }
            canvas.width = canvas.height = G * S;
            const ctx = canvas.getContext('2d');
            const pal = [c, checker(ctx, c, c2, 2), c2, checker(ctx, c2, '#ffffff', 2), '#ffffff'];
            const seed = Math.random() * 40;
            const bayer = [0, 0.5, 0.75, 0.25];
            drawCells(ctx, pal, 0, 0, G * S, G * S, S, 0, 0, (i, j) => {
                const bi = i - inset;
                const bj = j - inset;
                if (bi >= 0 && bj >= 0 && bi < B && bj < B) {
                    const idx = (bj * B + bi) * 4;
                    if (data[idx + 3] > 90) {
                        const lum = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
                        const dither = (bayer[(bj & 1) * 2 + (bi & 1)] - 0.375) * 0.35;
                        const v = clamp(lum + dither);
                        return v < 0.35 ? 0 : v < 0.55 ? 1 : v < 0.72 ? 2 : v < 0.86 ? 3 : 4;
                    }
                }
                // fundo: "paisagem" clara
                const v = fbm(i * 0.09 + seed, j * 0.12, seed, 3) + (j / G) * 0.18;
                return v < 0.47 ? 2 : v < 0.55 ? 3 : 4;
            });
        }).catch(() => {
            art.classList.add('no-pixel');
            canvas.remove();
        });
    }

    document.querySelectorAll('[data-pixel-src]').forEach(pixelStamp);

    // Arrastar a fileira de selos com o mouse
    const stamps = document.querySelector('[data-drag]');
    if (stamps) {
        let down = false, startX = 0, startScroll = 0, moved = false;
        stamps.addEventListener('pointerdown', (e) => {
            if (e.pointerType !== 'mouse') return;
            down = true;
            moved = false;
            startX = e.clientX;
            startScroll = stamps.scrollLeft;
        });
        window.addEventListener('pointermove', (e) => {
            if (!down) return;
            const dx = e.clientX - startX;
            if (Math.abs(dx) > 5) {
                moved = true;
                stamps.classList.add('is-dragging');
            }
            stamps.scrollLeft = startScroll - dx;
        });
        window.addEventListener('pointerup', () => {
            down = false;
            stamps.classList.remove('is-dragging');
        });
        stamps.addEventListener('click', (e) => {
            if (moved) {
                e.preventDefault();
                moved = false;
            }
        }, true);
    }

    /* =========================================================
       Acordeão
       ========================================================= */
    document.querySelectorAll('.acc__q').forEach((btn) => {
        btn.addEventListener('click', () => {
            const item = btn.closest('.acc__item');
            const open = !item.classList.contains('is-open');
            item.classList.toggle('is-open', open);
            btn.setAttribute('aria-expanded', String(open));
        });
    });

    /* =========================================================
       Capa do URL Sniffer — terminal ao vivo
       ========================================================= */
    const term = document.querySelector('[data-terminal]');
    const termState = { visible: false };
    if (term) watch(term, termState);
    const hosts = [
        'example.com/login', 'api.example.org/v1/users', 'cdn.example.net/app.js',
        'example.com/assets/logo.svg', 'auth.example.org/token', 'news.example.com/',
        'example.net/search?q=redes', 'static.example.com/style.css', 'api.example.org/v1/orders',
        'mail.example.com/inbox', 'example.org/docs/intro', 'cdn.example.net/fonts/geist.woff2'
    ];
    const methods = [['GET', 't-m'], ['GET', 't-m'], ['POST', 't-warn'], ['GET', 't-m'], ['DNS', 't-dim']];
    let termCount = 0;

    function pad(n) { return String(n).padStart(2, '0'); }

    function termLine() {
        if (!term) return;
        const now = new Date();
        const [m, cls] = methods[Math.floor(Math.random() * methods.length)];
        const host = hosts[Math.floor(Math.random() * hosts.length)];
        const status = m === 'POST' ? '201' : m === 'DNS' ? 'A' : Math.random() > 0.85 ? '304' : '200';
        const p = document.createElement('p');
        p.innerHTML = `<span class="t-dim">${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}</span> ` +
            `<span class="${cls}">${m.padEnd(4, ' ')}</span> ${host} <span class="t-ok">${status}</span>`;
        term.appendChild(p);
        termCount++;
        while (term.children.length > 14) term.removeChild(term.firstElementChild);
    }

    if (term) {
        for (let i = 0; i < 6; i++) termLine();
        if (!reduceMotion) {
            setInterval(() => { if (termState.visible) termLine(); }, 900);
        }
    }

    /* =========================================================
       Capa da Batalha Naval — tiros automáticos
       ========================================================= */
    const board = document.querySelector('[data-board]');
    const score = document.querySelector('[data-board-score]');
    const boardState = { visible: false };
    if (board) {
        watch(board, boardState);
        const ships = new Set([
            '1-1', '1-2', '1-3', '1-4',
            '3-6', '4-6', '5-6',
            '6-1', '6-2', '6-3',
            '8-7', '8-8',
            '2-8', '3-8',
            '7-4'
        ]);
        const cells = [];
        for (let r = 0; r < 10; r++) {
            for (let c = 0; c < 10; c++) {
                const s = document.createElement('span');
                const key = `${r}-${c}`;
                if (ships.has(key)) s.classList.add('ship');
                s.dataset.key = key;
                board.appendChild(s);
                cells.push(s);
            }
        }
        let hits = 0;
        let order = [];

        const resetBoard = () => {
            cells.forEach((c) => c.classList.remove('hit', 'miss'));
            hits = 0;
            if (score) score.textContent = '0 acertos';
            order = cells.slice().sort(() => Math.random() - 0.5).slice(0, 34);
            // garante alguns acertos
            cells.filter((c) => c.classList.contains('ship')).slice(0, 6).forEach((c) => {
                if (!order.includes(c)) order.splice(Math.floor(Math.random() * order.length), 0, c);
            });
        };

        const shoot = () => {
            if (!order.length) {
                resetBoard();
                return;
            }
            const cell = order.shift();
            if (cell.classList.contains('ship')) {
                cell.classList.add('hit');
                hits++;
                if (score) score.textContent = `${hits} ${hits === 1 ? 'acerto' : 'acertos'}`;
            } else {
                cell.classList.add('miss');
            }
        };

        resetBoard();
        for (let i = 0; i < 10; i++) shoot();
        if (!reduceMotion) setInterval(() => { if (boardState.visible) shoot(); }, 650);
    }

    /* =========================================================
       Rodapé — relógio e marca que sobe
       ========================================================= */
    const clockEl = document.querySelector('[data-clock]');
    const clockIcon = document.querySelector('[data-clock-icon] use');
    const fmt = new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false
    });

    function tickClock() {
        if (!clockEl) return;
        const parts = fmt.formatToParts(new Date());
        const h = Number(parts.find((p) => p.type === 'hour').value);
        clockEl.textContent = fmt.format(new Date());
        if (clockIcon) clockIcon.setAttribute('href', h >= 6 && h < 18 ? '#i-sun' : '#i-moon');
    }
    tickClock();
    setInterval(tickClock, 15000);

    const mark = document.querySelector('.footer__mark span');
    let lastRise = -1;

    function updateFooter() {
        if (!mark) return;
        const r = mark.parentElement.getBoundingClientRect();
        const k = reduceMotion ? 1 : clamp((vh - r.top) / (r.height + 60));
        if (Math.abs(k - lastRise) < 0.002) return;
        lastRise = k;
        mark.style.setProperty('--rise', k.toFixed(3));
    }

    /* =========================================================
       Contadores disparam quando o conteúdo do "Sobre" aparece
       ========================================================= */
    new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting && aboutIn > 0.6) runCounters();
    }, { threshold: 0.5 }).observe(document.querySelector('.stats'));

    const counterWatch = setInterval(() => {
        if (aboutIn > 0.6) {
            runCounters();
            clearInterval(counterWatch);
        }
    }, 200);

    /* =========================================================
       Medidas e início
       ========================================================= */
    function measureAll() {
        vw = window.innerWidth;
        vh = window.innerHeight;
        measureHero();
        smallSkies.forEach((s) => s.resize());
        globe.resize();
        seam.resize();
        measureCollage();
        lastGlobeP = -1;
        staticDrawn = false;
    }

    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(measureAll, 120);
    });

    measureAll();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureAll);
    window.addEventListener('load', measureAll);
    requestAnimationFrame(frame);
})();
