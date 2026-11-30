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

  /* comparsa a scalini (le parti già visibili partono subito) */
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 92%', once: true,
    onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 1, ease: 'power3.out', stagger: 0.07, delay: 0.1, overwrite: true, onComplete() { els.forEach((e) => { e.classList.add('is-in'); gsap.set(e, { clearProps: 'opacity,transform' }); }); } }),
  });
  window.addEventListener('pm:filtered', () => ScrollTrigger.refresh());

  /* immagini: si aprono da un riquadro arrotondato */
  $$('[data-img]').forEach((el) => {
    const img = el.querySelector('img');
    const cs = getComputedStyle(el);
    const r = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].join(' ');
    const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
    tl.to(el, { clipPath: `inset(0% 0% 0% 0% round ${r})`, duration: 1.3, ease: 'expo.out' });
    if (img) tl.to(img, { scale: 1, duration: 1.8, ease: 'expo.out' }, 0);
    tl.add(() => { el.classList.add('is-in'); gsap.set([el, img].filter(Boolean), { clearProps: 'clipPath,transform' }); });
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
