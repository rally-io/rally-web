// The orbit ring for "All events": every event photograph rides a tilted ring around the globe.
// The tile at the front is the picked event; the ones behind pass behind the Earth.
//
// Motion rules (after Emil Kowalski's gesture guidance):
// - While the pointer is down the ring tracks it 1:1: no easing, no spring.
// - On release a spring finishes the motion, seeded with the release velocity, so a fling travels
//   further than a nudge and lands on the nearest place. A grab mid-flight catches the ring.
// - Everything else (arrows, keys, clicking a side tile, the globe) uses the same spring, so the ring
//   is always interruptible and never restarts from zero.

export interface OrbitGlobe {
  centre(): { x: number; y: number };
  radius(): number;
}

interface OrbitOptions {
  /** Pinned, full-viewport stage the ring is drawn in. */
  stage: HTMLElement;
  /** One element per event, in data order. */
  tiles: HTMLElement[];
  rtl: boolean;
  /** False for reduced motion: jumps instead of springs, no entrance spin. */
  animate: boolean;
  /** Called when the place at the front changes (while moving too). */
  onFront(index: number, direction: number): void;
  /** Called when the front tile is chosen (click, Enter). */
  onOpen(index: number): void;
  /** Called when the ring leaves rest: a drag is claimed, a wheel swipe, goTo, nudge or the entrance. */
  onMove?(): void;
  /** Called when the ring comes to rest on a place: no drag, no spring, no entrance running. */
  onSettle?(front: number): void;
  globe(): OrbitGlobe | null;
}

const TAU = Math.PI * 2;
const mod = (v: number, n: number) => ((v % n) + n) % n;
/** How much the front place grows over its neighbours. */
const FRONT_SCALE = 1.22;

type AnyEventMap = HTMLElementEventMap & WindowEventMap & DocumentEventMap;

export function createOrbit({ stage, tiles, rtl, animate, onFront, onOpen, onMove, onSettle, globe }: OrbitOptions) {
  const abort = new AbortController();
  const on = <K extends keyof AnyEventMap>(target: EventTarget, type: K, fn: (event: AnyEventMap[K]) => void, options: AddEventListenerOptions = {}) =>
    target.addEventListener(type, fn as EventListener, { ...options, signal: abort.signal });
  const count = tiles.length;
  const step = TAU / count;
  // Next place sits to the right in English and to the left in Hebrew.
  const dir = rtl ? -1 : 1;
  const caption = stage.querySelector<HTMLElement>('.orbit__caption');

  // Ring position, in places: 0 puts tiles[0] at the front.
  let rot = 0;
  let velocity = 0;
  let target = 0;
  let spring = { stiffness: 0, damping: 0 };
  let moving = false;
  let front = 0;
  let spread = 1; // 0..1: ring radius during the entrance.

  // Layout, refreshed on resize.
  let W = 0;
  let H = 0;
  let tileW = 0;
  let tileH = 0;
  let rx = 0;
  let ry = 0;
  let cx = 0;
  let cy = 0;
  let pxPerPlace = 1;
  let lastSize = '';

  // Last styles written per tile, so a still ring costs nothing.
  const written = tiles.map(() => ({ transform: '', mask: '', z: '', shade: '' }));
  const shades = tiles.map((tile) => tile.querySelector<HTMLElement>('[data-shade]'));

  function setSpring(period: number, ratio: number) {
    const stiffness = (TAU / period) ** 2;
    spring = { stiffness, damping: 2 * ratio * Math.sqrt(stiffness) };
  }

  function layout() {
    W = stage.clientWidth;
    H = stage.clientHeight;
    const wide = W > H;
    const g = globe();
    const r = g?.radius() ?? Math.min(W, H) * 0.28;
    rx = wide ? Math.min(W * 0.41, Math.max(r * 2.25, 420)) : W * 0.7;
    ry = rx * (wide ? 0.28 : 0.36);
    // Neighbours at the front keep a clear gap between them.
    tileW = Math.round(Math.max(150, Math.min(wide ? rx * step * 0.8 : W * 0.5, 300)));
    tileH = Math.round(tileW * 0.72);
    pxPerPlace = rx * step;
    const size = `${tileW}x${tileH}`;
    if (size === lastSize) return;
    lastSize = size;
    for (const tile of tiles) {
      tile.style.width = `${tileW}px`;
      tile.style.height = `${tileH}px`;
    }
    written.forEach((w) => (w.transform = ''));
  }

  /** Where the ring is centred inside the stage: on the globe when the stage is pinned. */
  function centre() {
    const g = globe();
    const rect = stage.getBoundingClientRect();
    if (g) {
      // The globe is fixed to the viewport; the ring belongs to the stage, so it rises into
      // place with the page and meets the globe once the stage is pinned (stage top = 0).
      const c = g.centre();
      cx = c.x - rect.left;
      cy = c.y;
    } else {
      cx = W / 2;
      cy = H * 0.4;
    }
    return rect;
  }

  function draw() {
    const rect = centre();
    const g = globe();
    // The globe in stage coordinates.
    const gx = g ? g.centre().x - rect.left : -1e4;
    const gy = g ? g.centre().y - rect.top : -1e4;
    const gr = g ? g.radius() : 0;
    const radiusX = rx * spread;
    let radiusY = ry * spread;
    // Phones: the front tile must end above the caption (it grows to two lines on short screens).
    // Flatten the ring first, then lift it, so the title never sits on the photo.
    let lift = 0;
    if (W <= H && caption) {
      const limit = caption.getBoundingClientRect().top - rect.top - 12;
      const half = (tileH * FRONT_SCALE) / 2;
      const over = cy + radiusY + half - limit;
      if (over > 0) {
        const floor = ry * spread * 0.45;
        const squash = Math.min(over, radiusY - floor);
        radiusY -= squash;
        lift = over - squash;
      }
    }

    tiles.forEach((tile, i) => {
      // Shortest signed distance from the front, in places.
      const offset = mod(i - rot + count / 2, count) - count / 2;
      const angle = offset * step;
      const depth = Math.cos(angle); // 1 front, -1 back
      const x = cx + dir * radiusX * Math.sin(angle);
      const y = cy - lift + radiusY * depth;
      const near = (depth + 1) / 2;
      // The place at the front steps forward: it is the one being chosen.
      const lead = Math.max(0, 1 - Math.abs(offset));
      const scale = (0.4 + 0.6 * near ** 2.2) * (1 + (FRONT_SCALE - 1) * lead * lead * (3 - 2 * lead));
      const left = x - tileW / 2;
      const top = y - tileH / 2;
      const transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;

      // Behind the Earth: cut the globe's disc out of the tile, in the tile's own (unscaled) space.
      let mask = 'none';
      if (depth < 0 && gr > 0) {
        const lx = (gx - x) / scale + tileW / 2;
        const ly = (gy - y) / scale + tileH / 2;
        const lr = gr / scale;
        const reach = Math.hypot(Math.max(0, Math.abs(lx - tileW / 2) - tileW / 2), Math.max(0, Math.abs(ly - tileH / 2) - tileH / 2));
        if (reach < lr) mask = `radial-gradient(circle ${lr.toFixed(1)}px at ${lx.toFixed(1)}px ${ly.toFixed(1)}px, transparent ${(lr - 1).toFixed(1)}px, #000 ${lr.toFixed(1)}px)`;
      }
      const z = String(Math.round(near * 100) + 1);
      // Tiles darken as they go round the back, as if they left the light.
      const shade = (0.72 * (1 - near) ** 1.2).toFixed(3);

      const w = written[i];
      if (w.transform !== transform) tile.style.transform = w.transform = transform;
      if (w.mask !== mask) {
        tile.style.maskImage = mask;
        tile.style.webkitMaskImage = mask;
        w.mask = mask;
      }
      if (w.z !== z) tile.style.zIndex = w.z = z;
      if (shades[i] && w.shade !== shade) shades[i]!.style.opacity = w.shade = shade;
    });

    const nextFront = mod(Math.round(rot), count);
    if (nextFront !== front) {
      const direction = Math.sign(mod(nextFront - front + count / 2, count) - count / 2) || 1;
      front = nextFront;
      tiles.forEach((tile, i) => {
        tile.toggleAttribute('data-front', i === front);
        tile.tabIndex = i === front ? 0 : -1;
        tile.setAttribute('aria-current', String(i === front));
      });
      onFront(front, direction);
    }
  }

  /* ---------- The loop: runs only while something moves ---------- */
  let raf = 0;
  let last = 0;
  let dragging = false;
  let visible = false;
  // At rest: nothing is dragging, springing or entering. onMove/onSettle report the transitions.
  let resting = true;

  function leaveRest() {
    if (!resting) return;
    resting = false;
    onMove?.();
  }

  function checkRest() {
    if (resting || moving || dragging || entrance) return;
    resting = true;
    onSettle?.(front);
  }

  function tick(now: number) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (moving && !dragging) {
      // Semi-implicit Euler, in small steps so stiff springs stay stable.
      for (let t = 0; t < dt; t += 1 / 240) {
        const h = Math.min(1 / 240, dt - t);
        velocity += (-spring.stiffness * (rot - target) - spring.damping * velocity) * h;
        rot += velocity * h;
      }
      if (Math.abs(rot - target) < 0.0004 && Math.abs(velocity) < 0.002) {
        rot = target;
        velocity = 0;
        moving = false;
      }
    }
    if (entrance) {
      const p = Math.min(1, (now - entrance.start) / entrance.duration);
      spread = 0.55 + 0.45 * (1 - (1 - p) ** 3);
      if (p >= 1) entrance = null;
    }
    draw();
    checkRest();
    if (visible && (moving || dragging || entrance)) raf = requestAnimationFrame(tick);
  }

  function wake() {
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  /** Spin to a place (by data index), the short way round. */
  function goTo(index: number, options: { instant?: boolean } = {}) {
    const offset = mod(index - rot + count / 2, count) - count / 2;
    target = Math.round(rot + offset);
    if (!animate || options.instant) {
      if (Math.abs(rot - target) > 1e-6) leaveRest();
      rot = target;
      velocity = 0;
      moving = false;
      draw();
      checkRest();
      return;
    }
    leaveRest();
    setSpring(0.62, 0.82);
    moving = true;
    wake();
  }

  function nudge(by: number) {
    const base = moving ? target : Math.round(rot);
    target = base + by;
    leaveRest();
    if (!animate) {
      rot = target;
      draw();
      checkRest();
      return;
    }
    setSpring(0.55, 0.8);
    moving = true;
    wake();
  }

  /* ---------- Entrance: the ring opens out and spins in once, the first time it is seen ---------- */
  let entrance: { start: number; duration: number } | null = null;
  let introduced = false;
  function introduce() {
    if (introduced || !animate) return;
    introduced = true;
    entrance = { start: performance.now(), duration: 1400 };
    spread = 0.55;
    rot = target - 4;
    velocity = 0;
    leaveRest();
    setSpring(1.5, 0.9);
    moving = true;
    wake();
  }

  /* ---------- Drag and fling ---------- */
  let startX = 0;
  let startY = 0;
  let startRot = 0;
  let pointerId = -1;
  let claimed = false;
  let samples: { t: number; x: number }[] = [];
  let suppressClick = false;

  let suppressTimer = 0;

  on(stage, 'pointerdown', (event) => {
    // A touch drag ends with no click: never let its suppression swallow the next real tap.
    suppressClick = false;
    if (event.button !== 0 || (event.target as Element).closest('a, [data-orbit-ignore]')) return;
    // A second finger during a drag is ignored, so the ring never jumps to it.
    if (dragging) return;
    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    startRot = rot;
    claimed = false;
    samples = [{ t: event.timeStamp, x: event.clientX }];
  });

  on(stage, 'pointermove', (event) => {
    if (event.pointerId !== pointerId) return;
    // Released outside the stage without capture: end the gesture instead of dragging on hover.
    if (event.buttons === 0) {
      if (claimed) release(event);
      else pointerId = -1;
      return;
    }
    const dx = event.clientX - startX;
    if (!claimed) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(event.clientY - startY)) return;
      // A horizontal drag: take it, and catch the ring wherever it is.
      claimed = true;
      leaveRest();
      dragging = true;
      moving = false;
      velocity = 0;
      startRot = rot;
      startX = event.clientX;
      try {
        stage.setPointerCapture(pointerId);
      } catch {
        // The pointer is already gone; the drag still works while it stays over the stage.
      }
      stage.classList.add('is-dragging');
    }
    rot = startRot - ((event.clientX - startX) * dir) / pxPerPlace;
    samples.push({ t: event.timeStamp, x: event.clientX });
    if (samples.length > 6) samples.shift();
    draw();
  });

  function release(event: PointerEvent) {
    if (event.pointerId !== pointerId) return;
    pointerId = -1;
    if (!claimed) return;
    dragging = false;
    suppressClick = true;
    clearTimeout(suppressTimer);
    suppressTimer = window.setTimeout(() => (suppressClick = false), 400);
    stage.classList.remove('is-dragging');
    // Release velocity from the last ~80ms of movement, in places per second.
    const now = samples[samples.length - 1];
    const from = samples.find((s) => now.t - s.t < 80) ?? samples[0];
    const seconds = Math.max(0.008, (now.t - from.t) / 1000);
    const pxPerSecond = (now.x - from.x) / seconds;
    velocity = Math.max(-14, Math.min(14, (-pxPerSecond * dir) / pxPerPlace));
    if (!animate) {
      rot = Math.round(rot);
      velocity = 0;
      draw();
      checkRest();
      return;
    }
    // Land where the fling would carry the ring, on the nearest place.
    target = Math.round(rot + velocity * 0.32);
    setSpring(0.6, 0.78);
    moving = true;
    wake();
  }
  on(stage, 'pointerup', release);
  on(stage, 'lostpointercapture', release);
  on(stage, 'pointercancel', release);

  // A drag ends with a click on whatever was under the finger; that click is not a choice.
  on(
    stage,
    'click',
    (event) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.stopPropagation();
      event.preventDefault();
    },
    { capture: true },
  );

  /* ---------- Trackpad: horizontal swipes spin the ring; vertical ones still scroll the page ---------- */
  let wheelTimer = 0;
  on(
    stage,
    'wheel',
    (event) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.2) return;
      event.preventDefault();
      leaveRest();
      dragging = true;
      moving = false;
      rot += (event.deltaX * dir) / pxPerPlace;
      draw();
      clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => {
        dragging = false;
        target = Math.round(rot);
        setSpring(0.5, 0.85);
        moving = animate;
        if (!animate) rot = target;
        wake();
      }, 90);
    },
    { passive: false },
  );

  /* ---------- Tiles and keys ---------- */
  tiles.forEach((tile, i) => {
    on(tile, 'click', () => {
      if (i === front && !moving) onOpen(i);
      else goTo(i);
    });
  });

  on(stage, 'keydown', (event) => {
    if (!(event.target as Element).closest('[data-orbit-tile]')) return;
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    if (event.key === forward) nudge(1);
    else if (event.key === back) nudge(-1);
    else if (event.key === 'Home') goTo(0);
    else if (event.key === 'End') goTo(count - 1);
    else return;
    event.preventDefault();
    // Keep focus on the place that is coming to the front.
    requestAnimationFrame(() => tiles[mod(target, count)].focus({ preventScroll: true }));
  });

  /* ---------- Visibility and size ---------- */
  const resizeWatch = new ResizeObserver(() => {
    layout();
    draw();
  });
  resizeWatch.observe(stage);

  layout();
  tiles.forEach((tile, i) => {
    tile.tabIndex = i === 0 ? 0 : -1;
    tile.toggleAttribute('data-front', i === 0);
    tile.setAttribute('aria-current', String(i === 0));
  });
  draw();
  stage.classList.add('is-live');

  return {
    dispose() {
      abort.abort();
      cancelAnimationFrame(raf);
      raf = 0;
      visible = false;
      resizeWatch.disconnect();
    },
    goTo,
    next: () => nudge(1),
    previous: () => nudge(-1),
    /** Redraw for a moved globe or page; call on scroll while the section is on screen. */
    refresh() {
      if (!raf) draw();
    },
    /** The globe's size changed (it loads late, and eases in): lay out again. */
    relayout() {
      layout();
      if (!raf) draw();
    },
    setVisible(value: boolean) {
      visible = value;
      if (value && (moving || entrance)) wake();
    },
    introduce,
    get front() {
      return front;
    },
    /** True while nothing moves the ring. */
    get resting() {
      return resting;
    },
    /** True once the entrance has run (or will never run). */
    get ready() {
      return introduced || !animate;
    },
  };
}
