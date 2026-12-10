// A short, muted, self-hosted loop in the front tile of the event ring, once the ring comes to rest.
// At most one player lives at a time. The tile's photo underneath is never hidden: the video only
// fades in over it once it is really playing, and any failure leaves the photo showing.

export interface FrontVideoClip {
  src: string;
  poster: string;
}

interface FrontVideoOptions {
  /** One tile per event, in data order. */
  tiles: HTMLElement[];
  /** Reduced motion or `?motion=off`: never autoplay. */
  still: boolean;
  /** The loop for an event, or null when it has none. */
  clip(index: number): FrontVideoClip | null;
  /** Asked again when the wait ends: the section is on screen, no dialog, the tab is visible. */
  canPlay(): boolean;
}

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

const WAIT = 450;
const FADE_OUT = 120;

export function createFrontVideo({ tiles, still, clip, canPlay }: FrontVideoOptions) {
  const failed = new Set<number>();
  let timer = 0;
  let live: { index: number; box: HTMLElement; video: HTMLVideoElement } | null = null;

  /** Data saver, slow networks and "reduce data" all keep the photos still. */
  function frugal() {
    const connection = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
    if (connection?.saveData) return true;
    if (connection?.effectiveType === '2g' || connection?.effectiveType === 'slow-2g') return true;
    return window.matchMedia('(prefers-reduced-data: reduce)').matches;
  }

  function allowed(index: number) {
    return !still && !frugal() && !failed.has(index) && clip(index) !== null;
  }

  function teardown(player: NonNullable<typeof live>) {
    const { video, box } = player;
    video.pause();
    video.removeAttribute('src');
    video.load();
    box.remove();
  }

  /** Stop at once: no fade. */
  function stop() {
    clearTimeout(timer);
    timer = 0;
    if (!live) return;
    const player = live;
    live = null;
    teardown(player);
  }

  /** The ring started moving: fade the player out quickly, then remove it. */
  function move() {
    clearTimeout(timer);
    timer = 0;
    if (!live) return;
    const player = live;
    live = null;
    player.video.pause();
    player.box.classList.add('is-leaving');
    window.setTimeout(() => teardown(player), FADE_OUT);
  }

  function start(index: number) {
    stop();
    const source = clip(index);
    const tile = tiles[index];
    const image = tile?.querySelector('img');
    if (!source || !image || !allowed(index) || !canPlay()) return;

    const box = document.createElement('div');
    box.className = 'orbit__live';
    box.setAttribute('aria-hidden', 'true');
    const video = document.createElement('video');
    // Muted before the source is set, or autoplay is refused.
    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute('muted', '');
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.loop = true;
    video.preload = 'auto';
    video.setAttribute('disablepictureinpicture', '');
    video.setAttribute('disableremoteplayback', '');
    video.poster = source.poster;
    video.tabIndex = -1;
    box.append(video);
    image.after(box);

    const player = { index, box, video };
    live = player;
    const fail = () => {
      // A player that was already replaced or removed did not fail: it was stopped.
      if (live !== player) return;
      failed.add(index);
      stop();
    };
    video.addEventListener('playing', () => live === player && box.classList.add('is-on'), { once: true });
    video.addEventListener('error', fail, { once: true });
    video.src = source.src;
    const playing = video.play();
    playing?.catch(fail);
  }

  /** The ring came to rest on `index`: after a short wait, play its loop in the front tile. */
  function settle(index: number) {
    clearTimeout(timer);
    timer = 0;
    if (live?.index === index) return;
    stop();
    if (!allowed(index)) return;
    timer = window.setTimeout(() => {
      timer = 0;
      start(index);
    }, WAIT);
  }

  return { settle, move, stop };
}
