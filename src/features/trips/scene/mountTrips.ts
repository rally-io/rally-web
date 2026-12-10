// The Trips page's motion and behaviour, mounted onto markup rendered by TripsExperience.tsx: scroll-driven flight between the featured events,
// the event ring around the globe, the event page (dialog), and the event matcher.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import type { createEarth } from './earth';
import { createOrbit } from './orbit';
import { createFrontVideo } from './front-video';

/** Package prices are demonstration content (EUR per person). */
export interface ClientPackage {
  id: string;
  name: string;
  price: number;
}

export interface ClientEvent {
  id: string;
  lat: number;
  lon: number;
  name: string;
  city: string;
  country: string;
  venue: string;
  /** The dates, or the expected month (without the "Expected" label: see `expected`). */
  when: string;
  short: string;
  expected: boolean;
  line: string;
  modes: string[];
  month: number;
  season: string;
  summary: string;
  photo: string;
  alt: string;
  video: { src: string; poster: string } | null;
  packages: ClientPackage[];
}

export interface ClientData {
  locale: string;
  home: { lat: number; lon: number };
  events: ClientEvent[];
  /** Ids of the events the scroll flight visits, in order. */
  featured: string[];
  /** `closePick` keeps the literal {event} and {package} placeholders. */
  text: { expected: string; bestFit: string; closePick: string };
  rtl: boolean;
  /** The URL hash the page was opened with (`#event-<id>` opens that event): read once by the caller, so a
   *  second mount (React StrictMode) still sees it after the first one cleaned the URL. */
  hash: string;
}

gsap.registerPlugin(ScrollTrigger);

type AnyEventMap = HTMLElementEventMap & WindowEventMap & DocumentEventMap;

/**
 * Wires the scroll flight, the globe, the event ring, the event page dialog and the matcher onto `root`.
 * Returns a disposer: React unmounts the page on navigation (or remounts it on a language switch), so every
 * window/document listener, ticker callback, ScrollTrigger, WebGL context and smooth-scroll instance is undone.
 */
export function mountTrips(root: HTMLElement, data: ClientData): () => void {
  const cleanups: (() => void)[] = [];
  let disposed = false;
  // Every listener, on window/document and on the page's own elements, goes through `listen`: React can mount
  // the same markup twice (StrictMode in development), so element listeners must be removed as well.
  const abort = new AbortController();
  const listen = <K extends keyof AnyEventMap>(
    target: EventTarget,
    type: K,
    fn: (event: AnyEventMap[K]) => void,
    options: AddEventListenerOptions = {},
  ) => target.addEventListener(type, fn as EventListener, { ...options, signal: abort.signal });
  cleanups.push(() => abort.abort());

  const ctx = gsap.context(() => {
    // `?motion=off` gives a still page for screenshots and reviews.
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).get('motion') === 'off';
    const $ = <T extends Element>(selector: string, scope: ParentNode = root) => scope.querySelector<T>(selector);
    const $$ = <T extends Element>(selector: string, scope: ParentNode = root) => [...scope.querySelectorAll<T>(selector)];
    const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
    const smooth = (v: number) => v * v * (3 - 2 * v);


    const stopEls = $$<HTMLElement>('.stop');
    const rail = $<HTMLElement>('.rail');
    const railLinks = $$<HTMLAnchorElement>('.rail a');
    const veil = $<HTMLElement>('.veil')!;
    const indexLink = $<HTMLElement>('.index-open');
    const tourIndex = data.featured.map((id) => data.events.findIndex((e) => e.id === id));
    const pad = (n: number) => String(n).padStart(2, '0');
    const euroFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
    // Symbol first, no space, as everywhere in Rally; isolated LTR inside Hebrew.
    const euro = { format: (n: number) => (data.locale.startsWith('he') ? `\u2066${euroFormat.format(n)}\u2069` : euroFormat.format(n)) };
    const eventIndex = (id: string) => data.events.findIndex((e) => e.id === id);

    /** The dates, with an outline "Expected" tag in front of an unconfirmed month. */
    function whenNodes(ev: ClientEvent): (Node | string)[] {
      if (!ev.expected) return [ev.when];
      const tag = document.createElement('span');
      tag.className = 'tag tag--expected';
      tag.textContent = data.text.expected;
      return [tag, ' ', ev.when];
    }

    // three.js is large: load it after the page text is on screen.
    let earth: ReturnType<typeof createEarth> = null;
    import('./earth').then((module) => {
      if (disposed) return;
      earth = module.createEarth({
        canvas: $<HTMLCanvasElement>('#earth')!,
        home: data.home,
        stops: data.events,
        tour: tourIndex,
        rtl: data.rtl,
        animate: !still,
      });
      sync();
    });

    /* ---------- Smooth scroll ---------- */
    let lenis: Lenis | undefined;
    if (!still) {
      lenis = new Lenis({ lerp: 0.1 });
      lenis.on('scroll', ScrollTrigger.update);
      const smoothScroll = (time: number) => lenis!.raf(time * 1000);
      gsap.ticker.add(smoothScroll);
      gsap.ticker.lagSmoothing(0);
      cleanups.push(() => {
        gsap.ticker.remove(smoothScroll);
        gsap.ticker.lagSmoothing(500, 33);
        lenis?.destroy();
      });
    }

    /* ---------- The flight ---------- */
    // Share of each stop's scroll spent on: flying, diving, opening the photograph.
    const FLIGHT = [0.04, 0.62];
    const DIVE = [0.56, 0.84];
    const triggers: ScrollTrigger[] = [];
    const progress = stopEls.map(() => 0);
    let afterRoute = false;
    // The "all events" section: which event is picked, and how far the camera has dived onto it.
    let exploring = false;
    let pick = -1;
    let placeOpen = false;
    const place = { dive: 0 };
    const isWide = () => window.innerWidth > window.innerHeight;

    function setActive(index: number) {
      railLinks.forEach((link, i) => link.setAttribute('aria-current', String(i === index)));
      rail?.classList.toggle('is-on', index >= 0 && !afterRoute);
    }

    function sync() {
      let index = -1;
      for (let i = 0; i < progress.length; i++) if (progress[i] > 0) index = i;
      setActive(exploring ? -1 : index);
      // Hidden on the opening too, where the hero already offers "All events".
      indexLink?.classList.toggle('is-off', exploring || afterRoute || index < 0);
      if (!earth) return;
      if (exploring && !afterRoute) {
        // The globe pulls back and rises so the ring of events can orbit it.
        const wide = isWide();
        earth.pause(placeOpen);
        earth.set({ index: -1, flight: 0, dive: place.dive, aside: 0, explore: true, pick, zoom: wide ? 0.72 : 0.3, lift: wide ? 0.1 : 0.06 });
        return;
      }
      if (index < 0) {
        earth.pause(false);
        earth.set({ index: -1, flight: 0, dive: 0, aside: 1, explore: false, pick: -1, zoom: 0, lift: 0 });
        return;
      }
      const p = progress[index];
      // The canvas is hidden once this stop's photograph is fully open and the next has not begun.
      earth.pause(afterRoute || (p > 0.9 && p < 1));
      earth.set({
        index,
        flight: smooth(clamp01((p - FLIGHT[0]) / (FLIGHT[1] - FLIGHT[0]))),
        dive: clamp01((p - DIVE[0]) / (DIVE[1] - DIVE[0])),
        aside: index === 0 ? 1 - smooth(clamp01(p / 0.3)) : 0,
        explore: false,
        pick: -1,
        zoom: 0,
        lift: 0,
      });
    }

    if (still) {
      document.documentElement.classList.add('is-static');
      cleanups.push(() => document.documentElement.classList.remove('is-static'));
    } else {
      gsap.to('.hero__copy, .hero__cue', {
        opacity: 0,
        y: -60,
        ease: 'none',
        scrollTrigger: { trigger: '.hero', start: 'top top', end: '60% top', scrub: true },
      });

      stopEls.forEach((el, i) => {
        const photo = $<HTMLElement>('.stop__photo', el)!;
        const image = $<HTMLElement>('.stop__photo img', el)!;
        const info = $<HTMLElement>('.stop__info', el)!;
        const leg = $<HTMLElement>('.stop__leg', el)!;

        const timeline = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: el,
            start: 'top bottom',
            end: 'bottom bottom',
            scrub: true,
            onUpdate: (self) => {
              progress[i] = self.progress;
              sync();
            },
          },
        });
        triggers.push(timeline.scrollTrigger!);

        timeline
          // Where we are heading, shown while the globe turns.
          .fromTo(leg, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.14, ease: 'power2.out' }, 0.14)
          .to(leg, { opacity: 0, duration: 0.08 }, 0.6)
          // Arrival: the photograph opens from the stop itself, at the centre of the screen.
          .fromTo(photo, { clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)', duration: 0.22, ease: 'power2.in' }, 0.66)
          .fromTo(image, { scale: 1.35 }, { scale: 1.08, duration: 0.34, ease: 'power1.out' }, 0.66)
          .fromTo(info, { opacity: 0, y: 48 }, { opacity: 1, y: 0, duration: 0.1, ease: 'power2.out' }, 0.74)
          .set({}, {}, 1);

        // Leaving: the photograph drifts slower than the page as it is carried away.
        gsap.fromTo(
          image,
          { yPercent: 0 },
          { yPercent: 14, ease: 'none', immediateRender: false, scrollTrigger: { trigger: el, start: 'bottom bottom', end: 'bottom top', scrub: true } },
        );
      });

      document.fonts?.ready.then(() => !disposed && ScrollTrigger.refresh());
    }


    /* ---------- Jumps: rail, index, matcher, anchors ---------- */
    function scrollToY(y: number, duration = 0) {
      if (lenis) lenis.scrollTo(y, duration ? { duration, easing: (t: number) => 1 - Math.pow(1 - t, 3) } : { immediate: true, force: true });
      else window.scrollTo({ top: y });
    }

    // In-page jumps go into the browser history, so Back returns to where the visitor was
    // instead of leaving the page.
    const restoration = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    cleanups.push(() => (history.scrollRestoration = restoration));
    function remember(targetY: number, hash = '') {
      history.replaceState({ ...history.state, y: window.scrollY }, '');
      history.pushState({ y: targetY }, '', hash || location.pathname + location.search);
    }

    function veilTo(y: number) {
      if (still || Math.abs(y - window.scrollY) < window.innerHeight * 2.5) {
        scrollToY(y, still ? 0 : 1.2);
        return;
      }
      gsap
        .timeline()
        .to(veil, { opacity: 1, duration: 0.3 })
        .add(() => scrollToY(y))
        .to(veil, { opacity: 0, duration: 0.5 }, '+=0.1');
    }

    function flyToStop(id: string) {
      const index = data.featured.indexOf(id);
      const trigger = triggers[index];
      if (!trigger) {
        // Not on the scroll flight (or no scroll motion): open it from the globe instead.
        goToPlace(id);
        return;
      }
      const length = trigger.end - trigger.start;
      const takeOff = trigger.start + length * 0.1;
      const landed = trigger.start + length * 0.96;
      const nearby = Math.abs(window.scrollY - landed) < length * 1.2;
      remember(landed);
      if (nearby) {
        scrollToY(landed, 2.2);
        return;
      }
      // Far away: cut to the start of this leg behind a short fade, then fly it.
      gsap
        .timeline()
        .to(veil, { opacity: 1, duration: 0.3, ease: 'power1.out' })
        .add(() => scrollToY(takeOff))
        .to(veil, { opacity: 0, duration: 0.5, ease: 'power1.inOut' }, '+=0.1')
        .add(() => scrollToY(landed, 3), '-=0.3');
    }

    /* ---------- All events: the orbit ring, opened as an event page ---------- */
    const allSection = $<HTMLElement>('.all')!;
    const stage = $<HTMLElement>('[data-orbit]')!;
    const orbitTiles = $$<HTMLElement>('[data-orbit-tile]', stage);
    const dialog = $<HTMLDialogElement>('[data-place]')!;
    const placeImage = $<HTMLImageElement>('[data-place-img]')!;
    const placeTitle = $<HTMLElement>('[data-place-title]')!;
    const placeTitles = $<HTMLElement>('[data-place-titles]')!;
    const placeHead = $<HTMLElement>('[data-place-head]')!;
    const placeBody = $<HTMLElement>('[data-place-body]')!;
    const rtl = data.rtl;
    let opening: gsap.core.Timeline | undefined;

    const caption = {
      count: $<HTMLElement>('[data-orbit-count]', stage)!,
      name: $<HTMLElement>('[data-orbit-name]', stage)!,
      city: $<HTMLElement>('[data-orbit-city]', stage)!,
      when: $<HTMLElement>('[data-orbit-when]', stage)!,
      summary: $<HTMLElement>('[data-orbit-summary]', stage)!,
      text: $<HTMLElement>('.orbit__words', stage)!,
      status: $<HTMLElement>('[data-orbit-status]', stage)!,
    };
    // The event last announced to screen readers: the caption itself is not live, so a spin is not read tile by tile.
    let announced = 0;

    function announce(index: number) {
      if (index === announced) return;
      announced = index;
      const ev = data.events[index];
      const when = ev.expected ? `${data.text.expected} ${ev.when}` : ev.when;
      caption.status.textContent = `${ev.name}, ${ev.city}, ${when}, ${ev.summary}`;
    }

    /** The caption follows the event at the front; the new name enters from the side its tile came from. */
    function showCaption(index: number, direction: number) {
      const ev = data.events[index];
      caption.count.textContent = pad(index + 1);
      caption.name.textContent = ev.name;
      caption.city.textContent = ev.city;
      caption.when.replaceChildren(...whenNodes(ev));
      caption.summary.textContent = ev.summary;
      if (!still) {
        gsap.fromTo(
          caption.text,
          { x: 18 * direction * (rtl ? -1 : 1), opacity: 0.2 },
          { x: 0, opacity: 1, duration: 0.32, ease: 'power3.out', overwrite: true },
        );
      }
    }

    /** The front tile may play its loop only while the ring is on screen and nothing covers it. */
    let jumping = false;
    function canPreview() {
      return !jumping && exploring && !afterRoute && !dialog.open && !stage.classList.contains('is-away') && document.visibilityState === 'visible';
    }

    const frontVideo = createFrontVideo({
      tiles: orbitTiles,
      still,
      clip: (index) => data.events[index]?.video ?? null,
      canPlay: canPreview,
    });

    const orbit = createOrbit({
      stage,
      tiles: orbitTiles,
      rtl,
      animate: !still,
      globe: () => earth,
      onFront(index, direction) {
        pick = index;
        showCaption(index, direction);
        sync();
      },
      onOpen: (index) => openPlace(index),
      onMove: () => frontVideo.move(),
      onSettle(front) {
        announce(front);
        if (canPreview()) frontVideo.settle(front);
      },
    });

    /** Ask for the front loop again when the ring is already resting (section re-entered, dialog closed, tab shown). */
    function previewFront() {
      if (orbit.resting && orbit.ready && canPreview()) frontVideo.settle(orbit.front);
    }

    ScrollTrigger.create({
      trigger: '.all',
      start: 'top bottom',
      end: 'bottom top',
      onToggle: (self) => {
        exploring = self.isActive;
        orbit.setVisible(self.isActive);
        if (exploring) previewFront();
        else frontVideo.stop();
        sync();
      },
    });

    // The ring spins in once, as the section rises into view.
    ScrollTrigger.create({
      trigger: '.all',
      start: 'top 75%',
      once: true,
      onEnter: () => orbit.introduce(),
    });

    ScrollTrigger.create({
      trigger: '.match',
      // Off before the matcher's heading reaches the rail, not once it is already under it.
      start: 'top 70%',
      // After the route for good once the matcher rises, until scrolling back above it. (onToggle with
      // end: 'max' went inactive again at the very bottom of the page, bringing the route rail back.)
      onEnter: () => setAfterRoute(true),
      onLeaveBack: () => setAfterRoute(false),
    });
    function setAfterRoute(on: boolean) {
      afterRoute = on;
      if (on) frontVideo.stop();
      else previewFront();
      sync();
    }
    listen(window, 'resize', sync);

    listen(document, 'visibilitychange', () => {
      if (document.visibilityState === 'hidden') frontVideo.stop();
      else previewFront();
    });

    // The globe moves under the ring (it eases into place, and the page scrolls): keep them together.
    const followGlobe = () => {
      if (!exploring || afterRoute) return;
      if (place.dive === 0 && !placeOpen) orbit.relayout();
      else orbit.refresh();
    };
    gsap.ticker.add(followGlobe);
    cleanups.push(() => gsap.ticker.remove(followGlobe));

    listen($('[data-orbit-prev]', stage)!, 'click', () => orbit.previous());
    listen($('[data-orbit-next]', stage)!, 'click', () => orbit.next());
    listen($('[data-orbit-open]', stage)!, 'click', () => openPlace(orbit.front));

    function setPick(index: number) {
      pick = index;
      orbit.goTo(index);
      sync();
    }

    /* ---------- The event page ---------- */
    const bar = {
      name: $<HTMLElement>('[data-bar-name]', dialog)!,
      price: $<HTMLElement>('[data-bar-price]', dialog)!,
      label: $<HTMLElement>('[data-bar-label]', dialog)!,
      cta: $<HTMLAnchorElement>('[data-bar-cta]', dialog)!,
    };
    let panelWatch: IntersectionObserver | undefined;

    /** Highlight the matcher's package ("Best fit for you"); without one the template's own pick stays ("Our pick"). */
    function markFit(fit?: string) {
      const panels = $$<HTMLElement>('.pkg', placeBody);
      const chosen = fit ? panels.find((panel) => panel.dataset.pkg === fit) : undefined;
      if (!chosen) return;
      for (const panel of panels) {
        const on = panel === chosen;
        panel.classList.toggle('pkg--fit', on);
        $<HTMLElement>('[data-pkg-flag]', panel)!.textContent = on ? data.text.bestFit : '';
        // One primary button per view: the highlighted package's.
        $<HTMLElement>('.pkg__cta', panel)?.classList.toggle('btn--line', !on);
      }
    }

    /** Phones: scroll the package row so `panel` sits at its start edge (right in Hebrew). */
    function scrollToPanel(row: HTMLElement, panel: HTMLElement, smooth: boolean) {
      if (row.scrollWidth <= row.clientWidth + 1) return;
      const box = row.getBoundingClientRect();
      const rect = panel.getBoundingClientRect();
      const inset = parseFloat(getComputedStyle(row).scrollPaddingInlineStart) || 0;
      const delta = rtl ? rect.right - (box.right - inset) : rect.left - (box.left + inset);
      row.scrollBy({ left: delta, behavior: smooth ? 'smooth' : 'auto' });
    }

    /** The phone pager and the sticky bar follow the package panel in view. */
    function watchPanels(ev: ClientEvent) {
      panelWatch?.disconnect();
      const row = $<HTMLElement>('.packages', placeBody);
      const panels = $$<HTMLElement>('.pkg', placeBody);
      const pager = $$<HTMLButtonElement>('[data-pkg-go]', placeBody);
      if (!row || !panels.length) return;
      let current: HTMLElement | undefined;

      const show = (panel: HTMLElement) => {
        const pkg = ev.packages.find((p) => p.id === panel.dataset.pkg);
        if (!pkg || panel === current) return;
        current = panel;
        bar.name.textContent = pkg.name;
        bar.label.textContent = pkg.name;
        bar.price.textContent = euro.format(pkg.price);
        bar.cta.dataset.package = pkg.id;
        bar.cta.dataset.event = ev.id;
        pager.forEach((button) => button.setAttribute('aria-current', String(button.dataset.pkgGo === pkg.id)));
      };
      show(panels.find((panel) => panel.classList.contains('pkg--fit')) ?? panels[0]);

      const ratios = new Map<Element, number>();
      panelWatch = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) ratios.set(entry.target, entry.intersectionRatio);
          let best = current as Element | undefined;
          let bestRatio = (current && ratios.get(current)) || 0;
          ratios.forEach((ratio, panel) => {
            if (ratio > bestRatio + 0.01) {
              best = panel;
              bestRatio = ratio;
            }
          });
          if (best && bestRatio >= 0.5) show(best as HTMLElement);
        },
        { root: row, threshold: [0, 0.25, 0.5, 0.75, 1] },
      );
      panels.forEach((panel) => panelWatch!.observe(panel));

      pager.forEach((button) =>
        button.addEventListener('click', () => {
          const panel = panels.find((p) => p.dataset.pkg === button.dataset.pkgGo);
          if (panel) {
            scrollToPanel(row, panel, !still);
            show(panel);
          }
        }),
      );
    }

    function fillPlace(ev: ClientEvent, fit?: string) {
      // The event's content is rendered once, hidden, by React; a clone goes into the dialog shell.
      const source = $<HTMLElement>(`[data-event-source="${CSS.escape(ev.id)}"]`);
      if (!source) return;
      const content = source.cloneNode(true) as HTMLElement;
      // Ids exist only in the clone, so the hidden source never duplicates them.
      content.querySelectorAll<HTMLElement>('[data-pkg]').forEach((panel) => (panel.id = `pkg-${ev.id}-${panel.dataset.pkg}`));
      placeImage.srcset = `/trips/photos/events/${ev.photo}-960.webp 960w, /trips/photos/events/${ev.photo}-1920.webp 1920w`;
      placeImage.sizes = '100vw';
      placeImage.src = `/trips/photos/events/${ev.photo}-1920.webp`;
      placeImage.alt = ev.alt;
      placeTitle.textContent = ev.name;
      placeHead.replaceChildren(...[content.querySelector('[data-part="head"]')].filter((n): n is Element => n !== null));
      placeBody.replaceChildren(...[content.querySelector('[data-part="body"]')].filter((n): n is Element => n !== null));
      gsap.set([placeTitles, placeBody, placeImage], { clearProps: 'opacity,transform' });
      markFit(fit);
      watchPanels(ev);
    }

    function clearPlace() {
      panelWatch?.disconnect();
      panelWatch = undefined;
      // Also stops a highlight video that is still playing.
      placeBody.replaceChildren();
      placeHead.replaceChildren();
    }

    /** Opened: scroll to the top, focus the title, and start the phone package row on the highlighted package. */
    function showDialog() {
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      placeTitle.focus({ preventScroll: true });
      const row = $<HTMLElement>('.packages', placeBody);
      const highlighted = $<HTMLElement>('.pkg--fit', placeBody);
      if (row && highlighted) scrollToPanel(row, highlighted, false);
    }

    /** Circle clip centred on the globe, so the event page grows out of the picked event. */
    function iris(radius: string) {
      const c = earth?.centre() ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      return `circle(${radius} at ${Math.round(c.x)}px ${Math.round(c.y)}px)`;
    }

    /**
     * Open an event page. `fit` is the matcher's package for this visitor.
     * `push: false` reuses the current history entry (Back/Forward); `instant` skips the dive (shared links).
     */
    function openPlace(index: number, fit?: string, options: { push?: boolean; instant?: boolean } = {}) {
      const ev = data.events[index];
      // Also while the dive runs (the ring is away, the dialog not open yet): a second click is ignored.
      if (!ev || placeOpen || dialog.open || stage.classList.contains('is-away')) return;
      opening?.kill();
      jumping = false;
      frontVideo.stop();
      // Jump the hidden ring straight to the event, so the globe does not turn through the others during the dive.
      announced = index;
      pick = index;
      orbit.goTo(index, { instant: true });
      sync();
      fillPlace(ev, fit);
      // Back closes the event page; the hash makes it a link that can be shared.
      if (options.push !== false) {
        history.pushState({ y: window.scrollY, place: true, event: ev.id, fit: fit ?? null }, '', `${location.pathname}${location.search}#event-${ev.id}`);
      }
      if (still || options.instant) {
        if (!still) {
          stage.classList.add('is-away');
          place.dive = 1;
        }
        lenis?.stop();
        // Fully open, in the same circle the dive ends with, so closing can shrink it back to the globe.
        if (still) gsap.set(dialog, { clearProps: 'clipPath' });
        else gsap.set(dialog, { clipPath: iris('150vmax') });
        showDialog();
        placeOpen = true;
        sync();
        return;
      }
      // The ring steps back, the globe turns to the event and the camera drops toward it,
      // then the event page opens out of it.
      stage.classList.add('is-away');
      opening = gsap
        .timeline()
        .to(place, { dive: 1, duration: 0.9, ease: 'power2.in', onUpdate: sync }, 0.35)
        .add(() => {
          lenis?.stop();
          showDialog();
        }, 0.95)
        .fromTo(dialog, { clipPath: () => iris('0px') }, { clipPath: () => iris('150vmax'), duration: 0.9, ease: 'power2.inOut' }, 0.95)
        .fromTo(placeImage, { scale: 1.3 }, { scale: 1.06, duration: 1.4, ease: 'power2.out' }, 0.95)
        .fromTo([placeTitles, placeBody], { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }, 1.45)
        .add(() => {
          placeOpen = true;
          sync();
        });
    }

    function closePlace(immediate = false) {
      if (!dialog.open && !placeOpen && !stage.classList.contains('is-away')) return;
      opening?.kill();
      placeOpen = false;
      const done = () => {
        if (dialog.open) dialog.close();
        gsap.set(dialog, { clearProps: 'clipPath' });
        clearPlace();
        lenis?.start();
        // Focus returns to the event at the front of the ring.
        orbitTiles[orbit.front]?.focus({ preventScroll: true });
      };
      if (still || immediate) {
        place.dive = 0;
        stage.classList.remove('is-away');
        done();
        sync();
        return;
      }
      sync();
      opening = gsap
        .timeline()
        .to(dialog, { clipPath: () => iris('0px'), duration: 0.55, ease: 'power2.inOut' })
        .add(done)
        .to(place, { dive: 0, duration: 0.8, ease: 'power2.out', onUpdate: sync }, 0.15)
        .add(() => stage.classList.remove('is-away'), 0.45)
        .add(previewFront);
    }

    const sectionTop = (el: Element) => el.getBoundingClientRect().top + window.scrollY;

    /** From anywhere on the page: go to the ring, then open the event (with the matcher's package, if any). */
    function goToPlace(id: string, fit?: string) {
      const index = eventIndex(id);
      if (index < 0) return;
      const y = sectionTop(allSection);
      if (Math.abs(y - window.scrollY) < 4) {
        openPlace(index, fit);
        return;
      }
      remember(y);
      if (still) {
        scrollToY(y);
        openPlace(index, fit);
        return;
      }
      gsap
        .timeline()
        .to(veil, { opacity: 1, duration: 0.3 })
        .add(() => {
          // The event page opens next: no front loop for the ring meanwhile.
          jumping = true;
          frontVideo.stop();
          scrollToY(y);
          orbit.goTo(index, { instant: true });
          setPick(index);
        })
        .to(veil, { opacity: 0, duration: 0.5 }, '+=0.1')
        .add(() => {
          jumping = false;
          openPlace(index, fit);
        }, '-=0.1');
    }

    /** Straight onto an event page, with no dive: shared links and Back/Forward. */
    function jumpOpen(index: number, fit: string | undefined, push: boolean) {
      scrollToY(sectionTop(allSection));
      orbit.goTo(index, { instant: true });
      openPlace(index, fit, { instant: true, push });
    }

    $$<HTMLButtonElement>('[data-see]').forEach((button) => listen(button, 'click', () => goToPlace(button.dataset.see!)));

    // The markers on the globe can be picked directly.
    const notGlobe = '[data-orbit-tile], .orbit__caption, .all__head, a, button';
    listen(allSection, 'click', (event) => {
      if ((event.target as Element).closest(notGlobe)) return;
      const hit = earth?.nearest(event.clientX, event.clientY, 28) ?? -1;
      if (hit >= 0) openPlace(hit);
    });
    listen(allSection, 'pointermove', (event) => {
      if (event.pointerType !== 'mouse' || (event.target as Element).closest(notGlobe)) return;
      const hit = earth?.nearest(event.clientX, event.clientY, 28) ?? -1;
      stage.style.cursor = hit >= 0 ? 'pointer' : '';
    });

    // Highlights load only on request: a YouTube player with its own controls replaces the button.
    listen(dialog, 'click', (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('[data-highlight]');
      if (!button) return;
      const slot = button.closest<HTMLElement>('[data-player]');
      if (!slot) return;
      const params = new URLSearchParams({ autoplay: '1', rel: '0', playsinline: '1' });
      const start = Number(button.dataset.start);
      if (start > 0) params.set('start', String(start));
      const frame = document.createElement('iframe');
      frame.className = 'event__frame';
      frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(button.dataset.highlight!)}?${params}`;
      frame.title = button.dataset.title ?? '';
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      slot.classList.add('is-playing');
      slot.replaceChildren(frame);
      frame.focus();
    });

    // Closing goes through the history entry that opening added, so Back and the button agree.
    const leavePlace = () => (history.state?.place ? history.back() : closePlace());
    listen($('[data-place-close]')!, 'click', leavePlace);
    listen(dialog, 'cancel', (event) => {
      event.preventDefault();
      leavePlace();
    });

    // Closed natively (e.g. Escape where `cancel` cannot be prevented): resync the state and the history entry.
    listen(dialog, 'close', () => {
      // `close` is queued: a dialog that is open again by now (a remount reopened it) was not closed by this event.
      if (!placeOpen || dialog.open) return;
      closePlace(true);
      if (history.state?.place) history.back();
    });

    listen(window, 'popstate', (event) => {
          if (dialog.open || placeOpen || stage.classList.contains('is-away')) {
        closePlace();
        return;
      }
      const state = event.state;
      if (state?.place && typeof state.event === 'string') {
        const index = eventIndex(state.event);
        if (index >= 0) {
          jumpOpen(index, state.fit ?? undefined, false);
          return;
        }
      }
      if (typeof state?.y === 'number') veilTo(state.y);
    });

    /* ---------- "You picked": the package CTA's choice, announced in the closing section ---------- */
    const pickLine = $<HTMLElement>('[data-close-pick]');
    function announcePick(eventId: string, packageId: string) {
      const ev = data.events[eventIndex(eventId)];
      const pkg = ev?.packages.find((p) => p.id === packageId);
      if (!pickLine || !ev || !pkg) return;
      const name = document.createElement('span');
      name.lang = 'en';
      name.textContent = ev.name;
      const [before, rest = ''] = data.text.closePick.split('{event}');
      const [middle, after = ''] = rest.split('{package}');
      pickLine.replaceChildren(before, name, middle, pkg.name, after);
    }

    listen(root, 'click', (event) => {
      const target = event.target as Element;
      const jump = target.closest<HTMLAnchorElement>('[data-jump]');
      if (jump) {
        event.preventDefault();
        flyToStop(jump.dataset.jump!);
        return;
      }
      const link = target.closest<HTMLAnchorElement>('a[href^="#"]');
      if (!link) return;
      const destination = link.hash.length > 1 ? root.querySelector<HTMLElement>(`#${CSS.escape(link.hash.slice(1))}`) : null;
      if (!destination) return;
      event.preventDefault();
      if (link.dataset.package && link.dataset.event) announcePick(link.dataset.event, link.dataset.package);
      closePlace(true);
      const y = destination.getBoundingClientRect().top + window.scrollY;
      remember(y, link.hash);
      // Far sections are reached behind a fade instead of scrolling through every stop.
      veilTo(y);
      destination.setAttribute('tabindex', '-1');
      destination.focus({ preventScroll: true });
    });

    /* ---------- Event matcher ---------- */
    const form = $<HTMLFormElement>('[data-match]');
    if (form) {
      const hint = $<HTMLElement>('[data-match-hint]')!;
      const answer = $<HTMLElement>('[data-match-answer]')!;
      const name = $<HTMLElement>('[data-match-name]')!;
      const why = $<HTMLElement>('[data-match-why]')!;
      const pkgName = $<HTMLElement>('[data-match-package]')!;
      const pkgPrice = $<HTMLElement>('[data-match-price]')!;
      const go = $<HTMLButtonElement>('[data-match-go]')!;
      let matched: { ev: ClientEvent; pkg: ClientPackage } | undefined;

      listen(form, 'change', () => {
        const choice = new FormData(form);
        const mode = choice.get('mode');
        const when = choice.get('season');
        const budget = choice.get('budget');
        if (!mode || !when || !budget) return;
        const cap = budget === 'any' ? Infinity : Number(budget);

        // Mode +4 ("both" fits every event), season +2, any package within budget +1. Ties go to the earlier event.
        let best: ClientEvent | undefined;
        let bestScore = -1;
        for (const ev of data.events) {
          const score =
            (mode === 'both' || ev.modes.includes(String(mode)) ? 4 : 0) +
            (ev.season === when ? 2 : 0) +
            (ev.packages.some((p) => p.price <= cap) ? 1 : 0);
          if (score > bestScore) {
            bestScore = score;
            best = ev;
          }
        }
        if (!best) return;
        // The fit: the most expensive package within budget, or the cheapest if none fits.
        const within = best.packages.filter((p) => p.price <= cap);
        const pkg = within.length
          ? within.reduce((a, b) => (b.price > a.price ? b : a))
          : best.packages.reduce((a, b) => (b.price < a.price ? b : a));
        matched = { ev: best, pkg };

        hint.hidden = true;
        answer.hidden = false;
        name.textContent = best.name;
        why.replaceChildren(`${best.city}, ${best.country} · `, ...whenNodes(best));
        pkgName.textContent = pkg.name;
        pkgPrice.textContent = euro.format(pkg.price);
        if (!still) gsap.fromTo(answer, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.5, ease: 'expo.out', overwrite: true });
      });

      listen(go, 'click', () => matched && goToPlace(matched.ev.id, matched.pkg.id));
    }

    /* ---------- Shared links: #event-<id> opens that event page directly ---------- */
    const shared = /^#event-(.+)$/.exec(data.hash);
    const sharedIndex = shared ? eventIndex(decodeURIComponent(shared[1])) : -1;
    if (sharedIndex >= 0) {
      // The landing entry becomes the ring without a hash, so Back (or closing) stays on the page.
      history.replaceState({ y: sectionTop(allSection) }, '', location.pathname + location.search);
      jumpOpen(sharedIndex, undefined, true);
    }

    sync();


    /* ---------- Top bar: solid once the opening has scrolled away, so titles never run under it ---------- */
    const navBar = $<HTMLElement>('.nav');
    const solidNav = () => navBar?.classList.toggle('is-solid', window.scrollY > window.innerHeight * 0.6);
    listen(window, 'scroll', solidNav, { passive: true });
    solidNav();

    // The event page's Back bar gets a backdrop once the photo has scrolled under it.
    listen(dialog, 'scroll', () => dialog.classList.toggle('is-scrolled', dialog.scrollTop > 120), { passive: true });

    cleanups.push(() => {
      opening?.kill();
      panelWatch?.disconnect();
      frontVideo.stop();
      orbit.dispose();
      earth?.dispose();
      if (dialog.open) dialog.close();
      // React may mount this same markup again (StrictMode): leave no state behind in the DOM.
      stage.classList.remove('is-away');
      navBar?.classList.remove('is-solid');
      clearPlace();
    });
  }, root);

  return () => {
    disposed = true;
    for (const cleanup of cleanups.reverse()) cleanup();
    ctx.revert();
  };
}
