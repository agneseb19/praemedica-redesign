/**
 * Movimento: smooth scroll (Lenis), titoli che emergono per righe, comparsa a scalini,
 * immagini che si aprono e si muovono in profondità, parallasse, numeri che contano, caroselli che avanzano,
 * loghi in scorrimento, barra di avanzamento, carosello dei macchinari bloccato (desktop).
 * Con prefers-reduced-motion tutto resta fermo e leggibile.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger, SplitText);
(window as any).__pmMotion = true;

const root = document.documentElement;
const reduced = root.classList.contains('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];

if (reduced) root.classList.add('reduced');
else init();

function init() {
  const lenis = new Lenis({ lerp: 0.1 });
  (window as any).__lenis = lenis;
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);

  /* titoli: righe che salgono da una maschera */
  (document.fonts?.ready ?? Promise.resolve()).then(() => {
    $$('[data-lines]').forEach((el) => {
      const first = el.getBoundingClientRect().top < window.innerHeight * 0.9;
      SplitText.create(el, {
        type: 'lines', mask: 'lines', linesClass: 'line-mask', autoSplit: true,
        onSplit(self) {
          gsap.set(el, { visibility: 'visible' });
          return gsap.from(self.lines, {
            yPercent: 110, duration: 1.1, ease: 'expo.out', stagger: 0.08, delay: first ? 0.15 : 0,
            scrollTrigger: first ? undefined : { trigger: el, start: 'top 88%', once: true },
          });
        },
      });
    });
    ScrollTrigger.refresh();
  });

  /* comparsa a scalini: gli elementi salgono da più in basso, con una leggera rotazione 3D
     e una sfocatura che si toglie (le parti già visibili partono subito) */
  gsap.set('[data-reveal]', { opacity: 0, y: 64, rotationX: 9, scale: 0.97, filter: 'blur(6px)', transformPerspective: 900, transformOrigin: '50% 100%' });
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 94%', once: true,
    onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, rotationX: 0, scale: 1, filter: 'blur(0px)', duration: 1.25, ease: 'expo.out', stagger: 0.09, delay: 0.05, overwrite: true, onComplete() { els.forEach((e) => { e.classList.add('is-in'); gsap.set(e, { clearProps: 'opacity,transform,filter' }); }); } }),
  });
  window.addEventListener('pm:filtered', () => ScrollTrigger.refresh());

  /* immagini: si aprono mentre scorri, da un riquadro più piccolo, e la foto si assesta */
  $$('[data-img]').forEach((el) => {
    const img = el.querySelector('img');
    const cs = getComputedStyle(el);
    const r = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].join(' ');
    el.classList.add('is-in');
    const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 98%', end: 'top 45%', scrub: 0.6 } });
    tl.fromTo(el, { clipPath: `inset(16% 9% 16% 9% round ${r})` }, { clipPath: `inset(0% 0% 0% 0% round ${r})`, ease: 'power2.out' });
    if (img) tl.fromTo(img, { scale: 1.3 }, { scale: 1, ease: 'power2.out' }, 0);
  });

  /* parallasse leggera */
  $$('[data-parallax]').forEach((el) => {
    const a = Number(el.dataset.parallax || 6);
    gsap.fromTo(el, { yPercent: -a }, { yPercent: a, ease: 'none', scrollTrigger: { trigger: el.parentElement ?? el, start: 'top bottom', end: 'bottom top', scrub: true } });
  });

  /* ---------- movimento aggiunto: calmo, chiaro, mai necessario per leggere ---------- */
  root.classList.add('motion');

  /* barra di avanzamento della pagina, sottile, in alto */
  const bar = document.createElement('div');
  bar.className = 'scroll-bar';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);
  gsap.to(bar, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });

  /* titoli di sezione: le lineette accanto al numero si disegnano */
  $$('.sh').forEach((el) => ScrollTrigger.create({ trigger: el, start: 'top 88%', once: true, onEnter: () => el.classList.add('is-in') }));

  /* numeri che contano da zero quando compaiono */
  $$('[data-count]').forEach((el) => {
    const target = parseInt((el.textContent ?? '').replace(/[^0-9]/g, '') || '0', 10);
    if (!target) return;
    const obj = { v: 0 };
    el.textContent = '0';
    gsap.to(obj, {
      v: target, duration: Math.min(2, 0.8 + target / 120), ease: 'power2.out',
      scrollTrigger: { trigger: el, start: 'top 92%', once: true },
      onUpdate: () => { el.textContent = String(Math.round(obj.v)); },
    });
  });

  /* immagini: dopo l'apertura, un leggero movimento di profondità allo scroll */
  $$('[data-img]').forEach((fig) => {
    const pic = fig.querySelector('picture') ?? fig.querySelector('img');
    if (!pic || getComputedStyle(fig).overflow === 'visible' || fig.offsetHeight < 160) return;
    gsap.fromTo(pic, { yPercent: -3.5, scale: 1.07 }, { yPercent: 3.5, scale: 1.07, ease: 'none', scrollTrigger: { trigger: fig, start: 'top bottom', end: 'bottom top', scrub: true } });
  });

  /* apertura della home: la foto arriva con uno zoom lento */
  const heroPic = document.querySelector('.hero__pic picture, .hero__pic img');
  if (heroPic) gsap.fromTo(heroPic, { scale: 1.08 }, { scale: 1, duration: 2.6, ease: 'power2.out' });

  /* aperture interne: la foto si avvicina appena */
  $$('.sh-hero__pic img, .ph__media img, .mh__pic img, .rh__tile img').forEach((img) => gsap.fromTo(img, { scale: 1.06 }, { scale: 1, duration: 2, ease: 'power2.out' }));

  /* caroselli (specialisti, recensioni): avanzano piano da soli, si fermano se li tocchi o ci passi sopra */
  $$('[data-rail]').forEach((rail) => {
    let paused = false, timer = 0;
    const stop = () => { paused = true; };
    const resume = () => { paused = false; };
    rail.addEventListener('pointerenter', stop);
    rail.addEventListener('pointerleave', resume);
    rail.addEventListener('focusin', stop);
    rail.addEventListener('focusout', resume);
    rail.addEventListener('touchstart', stop, { passive: true });
    const step = () => {
      if (paused || rail.scrollWidth <= rail.clientWidth + 4) return;
      const item = rail.firstElementChild as HTMLElement | null;
      const w = (item?.getBoundingClientRect().width ?? 300) + (parseFloat(getComputedStyle(rail).columnGap) || 16);
      const atEnd = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 8;
      rail.scrollTo({ left: atEnd ? 0 : rail.scrollLeft + w, behavior: 'smooth' });
    };
    new IntersectionObserver(([en]) => {
      clearInterval(timer);
      if (en.isIntersecting) timer = window.setInterval(step, 3800);
    }, { threshold: 0.4 }).observe(rail);
  });

  /* loghi delle convenzioni: scorrimento continuo (si ferma passandoci sopra) */
  $$('[data-marquee]').forEach((list) => {
    [...list.children].forEach((li) => {
      const c = li.cloneNode(true) as HTMLElement;
      c.setAttribute('aria-hidden', 'true');
      c.querySelectorAll('a').forEach((a) => a.setAttribute('tabindex', '-1'));
      list.appendChild(c);
    });
    list.classList.add('is-marquee');
  });

  /* aperture: scorrendo, il testo sale e sfuma mentre la foto si avvicina */
  [
    ['.hero', '.hero__copy', '.hero__pic'],
    ['.sh-hero', '.sh-hero__in', '.sh-hero__pic'],
    ['.ph', '.ph__in', '.ph__media'],
    ['.mh', '.mh__in', '.mh__pic'],
    ['.lb', '.lb__top', '.lb__plate'],
    ['.rh', '.rh__in', '.rh__mosaic'],
    ['.th', '.th__in', '.th__stage'],
  ].forEach(([sec, txt, pic]) => {
    const s = document.querySelector<HTMLElement>(sec);
    if (!s) return;
    const tl = gsap.timeline({ scrollTrigger: { trigger: s, start: 'top top', end: 'bottom top', scrub: true } });
    const t = s.querySelector(txt), p = s.querySelector(pic);
    if (t) tl.to(t, { y: -90, opacity: 0.15, ease: 'none' }, 0);
    if (p) tl.to(p, { scale: 1.06, y: 40, ease: 'none' }, 0);
  });

  /* titoli di sezione: entrano con un piccolo ingrandimento */
  $$('.sh').forEach((el) => gsap.fromTo(el, { scale: 0.94, opacity: 0.4 }, { scale: 1, opacity: 1, ease: 'none', scrollTrigger: { trigger: el, start: 'top 98%', end: 'top 60%', scrub: true } }));

  /* parole che si accendono una dopo l'altra mentre scorri */
  (document.fonts?.ready ?? Promise.resolve()).then(() => {
    $$('[data-words]').forEach((el) => {
      const split = SplitText.create(el, { type: 'words' });
      gsap.fromTo(split.words, { opacity: 0.16 }, { opacity: 1, stagger: 0.08, ease: 'none', scrollTrigger: { trigger: el, start: 'top 85%', end: 'bottom 45%', scrub: true } });
    });
  });

  /* grandi scritte che scorrono con lo scroll */
  $$('[data-scrollx]').forEach((el) => {
    const dir = el.dataset.scrollx === 'right' ? 1 : -1;
    gsap.fromTo(el, { xPercent: dir < 0 ? 0 : -25 }, { xPercent: dir < 0 ? -25 : 0, ease: 'none', scrollTrigger: { trigger: el.parentElement ?? el, start: 'top bottom', end: 'bottom top', scrub: true } });
  });

  /* schede: con il mouse si inclinano appena in 3D */
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    $$('.sv4 li, .ph__c, .doc > a, .q0__c, .pillar, .tile, .menu__g, .dist li, .r0-q__c').forEach((card) => {
      gsap.set(card, { transformPerspective: 900 });
      const rx = gsap.quickTo(card, 'rotationX', { duration: 0.6, ease: 'power3.out' });
      const ry = gsap.quickTo(card, 'rotationY', { duration: 0.6, ease: 'power3.out' });
      card.addEventListener('pointermove', (e) => {
        const b = card.getBoundingClientRect();
        ry(((e.clientX - b.left) / b.width - 0.5) * 7);
        rx(-((e.clientY - b.top) / b.height - 0.5) * 7);
      });
      card.addEventListener('pointerleave', () => { rx(0); ry(0); });
    });
  }

  /* alta diagnostica (desktop): la sezione si ferma e i macchinari si susseguono come prodotti */
  gsap.matchMedia().add('(min-width: 1025px)', () => {
    const prod = document.querySelector<HTMLElement>('[data-prod]');
    if (!prod) return;
    const items = $$('[data-prod-item]', prod), dots = $$('[data-prod-dot]', prod);
    let cur = -1;
    const set = (i: number) => {
      if (i === cur) return;
      cur = i;
      items.forEach((it, k) => { it.classList.toggle('is-on', k === i); it.classList.toggle('is-past', k < i); });
      dots.forEach((d, k) => d.classList.toggle('is-on', k === i));
    };
    const st = ScrollTrigger.create({
      trigger: prod, start: 'top top', end: 'bottom bottom',
      onUpdate: (s) => set(Math.min(items.length - 1, Math.floor(s.progress * items.length * 0.999))),
    });
    return () => st.kill();
  });

  window.addEventListener('load', () => ScrollTrigger.refresh());
}
