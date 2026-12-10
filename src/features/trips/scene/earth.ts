// Real-time Earth for the trips page: day and night textures blended by a fixed sun,
// thin atmosphere, clouds, stars, stop markers and the flight arc between two stops.
import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';

export interface EarthPoint {
  lat: number;
  lon: number;
}

export interface EarthState {
  /** Index of the stop being flown to, or -1 while still in the opening. */
  index: number;
  /** 0..1 along the flight to that stop. */
  flight: number;
  /** 0..1 camera dive onto the stop. */
  dive: number;
  /** -1..1: how far the globe sits off-centre to make room for text. Negative lifts it on phones. */
  aside: number;
  /** True in the "all destinations" section: no route, the globe turns to the picked stop. */
  explore: boolean;
  /** Index of the picked stop while exploring, or -1. */
  pick: number;
  /** Extra camera distance, as a share of the normal one: the globe shrinks to leave room for the orbit ring. */
  zoom: number;
  /** How far the globe is raised, as a share of the viewport height. */
  lift: number;
}

interface EarthOptions {
  canvas: HTMLCanvasElement;
  home: EarthPoint;
  /** Every destination: each gets a marker. */
  stops: EarthPoint[];
  /** Indexes into `stops` that the scroll flight visits, in order. */
  tour: number[];
  rtl: boolean;
  animate: boolean;
}

const DEG = Math.PI / 180;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Position on the unit sphere, matching three's SphereGeometry UV mapping. */
function onSphere({ lat, lon }: EarthPoint, radius = 1) {
  const phi = (90 - lat) * DEG;
  const theta = (lon + 180) * DEG;
  return new Vector3(-radius * Math.sin(phi) * Math.cos(theta), radius * Math.cos(phi), radius * Math.sin(phi) * Math.sin(theta));
}

function toLatLon(v: Vector3): EarthPoint {
  const n = v.clone().normalize();
  return { lat: 90 - Math.acos(n.y) / DEG, lon: Math.atan2(n.z, -n.x) / DEG - 180 };
}

function slerp(a: Vector3, b: Vector3, t: number) {
  const angle = a.angleTo(b);
  if (angle < 1e-5) return a.clone();
  const s = Math.sin(angle);
  return a
    .clone()
    .multiplyScalar(Math.sin((1 - t) * angle) / s)
    .add(b.clone().multiplyScalar(Math.sin(t * angle) / s));
}

export function createEarth({ canvas, home, stops, tour, rtl, animate }: EarthOptions) {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  renderer.setClearColor(new Color('#05070b'));

  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.1, 200);
  const side = rtl ? -1 : 1;
  const sunDirection = new Vector3(-0.95 * side, 0.4, 0.2).normalize();

  const tilt = new Group();
  const spin = new Group();
  tilt.add(spin);
  scene.add(tilt);

  const loader = new TextureLoader();
  const load = (file: string, srgb = true) => {
    const texture = loader.load(`/trips/earth/${file}`, () => {
      pending -= 1;
      if (pending === 0) canvas.classList.add('is-ready');
      dirty = true;
    });
    if (srgb) texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  };
  let pending = 3;

  const globe = new Mesh(
    new SphereGeometry(1, 96, 64),
    new ShaderMaterial({
      uniforms: {
        dayMap: { value: load('earth_atmos_2048.jpg') },
        nightMap: { value: load('earth_lights_2048.png') },
        sunDirection: { value: sunDirection },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vPositionW;
        void main() {
          vUv = uv;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vec4 world = modelMatrix * vec4(position, 1.0);
          vPositionW = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D dayMap;
        uniform sampler2D nightMap;
        uniform vec3 sunDirection;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vPositionW;
        void main() {
          vec3 n = normalize(vNormalW);
          float light = dot(n, sunDirection);
          float dayAmount = smoothstep(-0.18, 0.32, light);
          vec3 day = texture2D(dayMap, vUv).rgb;
          vec3 night = texture2D(nightMap, vUv).rgb;
          vec3 lit = day * (0.06 + 1.1 * max(light, 0.0));
          vec3 dark = night * vec3(1.0, 0.82, 0.58) * 1.7 + day * 0.045;
          vec3 color = mix(dark, lit, dayAmount);
          vec3 view = normalize(cameraPosition - vPositionW);
          float rim = pow(1.0 - max(dot(n, view), 0.0), 3.2);
          color += vec3(0.22, 0.46, 1.0) * rim * (0.12 + 0.5 * dayAmount);
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  spin.add(globe);

  const clouds = new Mesh(
    new SphereGeometry(1.008, 64, 48),
    new MeshLambertMaterial({ map: load('earth_clouds_1024.png'), transparent: true, opacity: 0.55, depthWrite: false }),
  );
  spin.add(clouds);
  const sun = new DirectionalLight(0xffffff, 2.4);
  sun.position.copy(sunDirection);
  scene.add(sun);

  const atmosphere = new Mesh(
    new SphereGeometry(1.07, 64, 48),
    new ShaderMaterial({
      side: BackSide,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { sunDirection: { value: sunDirection } },
      vertexShader: /* glsl */ `
        varying vec3 vNormalV;
        varying vec3 vNormalW;
        void main() {
          vNormalV = normalize(normalMatrix * normal);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 sunDirection;
        varying vec3 vNormalV;
        varying vec3 vNormalW;
        void main() {
          float glow = pow(max(0.0, 0.62 - dot(vNormalV, vec3(0.0, 0.0, 1.0))), 3.0);
          float lit = 0.25 + 0.75 * smoothstep(-0.4, 0.5, dot(normalize(vNormalW), -sunDirection) * -1.0);
          gl_FragColor = vec4(vec3(0.3, 0.55, 1.0) * glow * lit * 2.2, 1.0);
        }
      `,
    }),
  );
  scene.add(atmosphere);

  // Stars.
  const starPositions: number[] = [];
  for (let i = 0; i < 1400; i++) {
    const v = new Vector3().randomDirection().multiplyScalar(60 + Math.random() * 40);
    starPositions.push(v.x, v.y, v.z);
  }
  const starGeometry = new BufferGeometry();
  starGeometry.setAttribute('position', new Float32BufferAttribute(starPositions, 3));
  scene.add(new Points(starGeometry, new PointsMaterial({ color: 0xdfe6ff, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.7 })));

  // Stop markers.
  const points = [home, ...stops];
  const vectors = points.map((p) => onSphere(p));
  const markerGeometry = new SphereGeometry(0.009, 12, 12);
  const idleMaterial = new MeshBasicMaterial({ color: 0xffffff });
  const activeMaterial = new MeshBasicMaterial({ color: 0xccff00 });
  const markers = vectors.map((v) => {
    const marker = new Mesh(markerGeometry, idleMaterial);
    marker.position.copy(v).multiplyScalar(1.004);
    spin.add(marker);
    return marker;
  });

  // One arc per leg of the tour: each tour stop is reached from the one before it (or from home).
  const arcMaterial = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
  const legs = tour.map((stopIndex, i) => {
    const from = vectors[i === 0 ? 0 : tour[i - 1] + 1];
    const to = vectors[stopIndex + 1];
    const height = 0.05 + 0.22 * (from.angleTo(to) / Math.PI);
    const curvePoints: Vector3[] = [];
    for (let s = 0; s <= 48; s++) {
      const t = s / 48;
      curvePoints.push(slerp(from, to, t).multiplyScalar(1.004 + height * Math.sin(Math.PI * t)));
    }
    const curve = new CatmullRomCurve3(curvePoints);
    const tube = new Mesh(new TubeGeometry(curve, 96, 0.0028, 6, false), arcMaterial);
    tube.visible = false;
    spin.add(tube);
    return { from, to, curve, tube, indexCount: tube.geometry.index!.count };
  });

  const ball = new Mesh(new SphereGeometry(0.016, 16, 16), activeMaterial);
  ball.visible = false;
  spin.add(ball);

  const state: EarthState = { index: -1, flight: 0, dive: 0, aside: 1, explore: false, pick: -1, zoom: 0, lift: 0 };
  // Zoom and lift ease toward their targets so the globe glides into the orbit section.
  const frameShape = { zoom: 0, lift: 0 };
  // Where the globe is turned to right now; eased toward the target while exploring.
  const view = { lat: home.lat * 0.75, lon: home.lon - 14 };
  let dirty = true;
  let paused = false;
  let width = 1;
  let height = 1;
  let time = 0;
  let last = performance.now();

  function resize() {
    width = canvas.clientWidth || 1;
    height = canvas.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 700 ? 1.75 : 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    dirty = true;
  }

  /** Camera distance from the globe's centre for the current state. */
  function distance() {
    const aspect = width / height;
    // Keep the whole globe in frame on narrow screens.
    const base = 3.5 / Math.min(1, aspect * 1.05);
    const dive = state.dive * state.dive;
    return base * (1 - 0.5 * dive) * (1 + (aspect > 1 ? 0.22 : 0.3) * Math.abs(state.aside)) * (1 + frameShape.zoom);
  }

  function frame(dt: number) {
    const aspect = width / height;
    const wide = aspect > 1;
    if (animate) {
      const ease = 1 - Math.exp(-dt * 5);
      frameShape.zoom += (state.zoom - frameShape.zoom) * ease;
      frameShape.lift += (state.lift - frameShape.lift) * ease;
      if (Math.abs(state.zoom - frameShape.zoom) > 1e-4 || Math.abs(state.lift - frameShape.lift) > 1e-4) dirty = true;
    } else {
      frameShape.zoom = state.zoom;
      frameShape.lift = state.lift;
    }
    camera.position.set(0, 0, distance());

    // Opening: the globe sits to one side (or low on phones) to leave room for the headline.
    const offsetX = wide ? -state.aside * 0.27 * width * side : 0;
    const offsetY = (wide ? 0 : -state.aside * 0.24 * height) + frameShape.lift * height;
    camera.setViewOffset(width, height, offsetX, offsetY, width, height);
    camera.updateProjectionMatrix();

    let focus: EarthPoint;
    if (state.explore) {
      const picked = stops[state.pick];
      focus = picked ? { lat: picked.lat, lon: picked.lon } : { lat: 24, lon: home.lon - 22 + Math.sin(time * 0.1) * 14 };
      legs.forEach((leg) => (leg.tube.visible = false));
      ball.visible = false;
    } else if (state.index < 0) {
      focus = { lat: home.lat * 0.75, lon: home.lon - 14 + Math.sin(time * 0.12) * 10 };
      legs.forEach((leg) => (leg.tube.visible = false));
      ball.visible = false;
    } else {
      const leg = legs[state.index];
      const t = clamp01(state.flight);
      focus = toLatLon(slerp(leg.from, leg.to, t));
      legs.forEach((other, i) => (other.tube.visible = i === state.index && t > 0.001));
      leg.tube.geometry.setDrawRange(0, Math.floor((leg.indexCount * t) / 3) * 3);
      ball.visible = t > 0.001 && t < 0.999;
      if (ball.visible) ball.position.copy(leg.curve.getPoint(t));
    }
    // Markers and the ball keep a steady size on screen while the camera dives.
    const near = Math.max(0.2, (camera.position.z - 1) / 2.5);
    const steady = Math.min(1, near);
    const activeMarker = state.explore ? state.pick + 1 : state.index >= 0 && state.flight > 0.98 ? tour[state.index] + 1 : 0;
    markers.forEach((marker, i) => {
      const active = i > 0 && i === activeMarker;
      marker.material = active ? activeMaterial : idleMaterial;
      marker.scale.setScalar((active ? 2.2 : state.explore && i > 0 ? 1.4 : 1) * steady);
    });
    ball.scale.setScalar(steady);

    if (state.explore && animate) {
      // Turn toward the target the short way round.
      const ease = 1 - Math.exp(-dt * 4.2);
      view.lat += (focus.lat - view.lat) * ease;
      view.lon += ((((focus.lon - view.lon) % 360) + 540) % 360 - 180) * ease;
    } else {
      view.lat = focus.lat;
      view.lon = focus.lon;
    }
    spin.rotation.y = -(view.lon + 90) * DEG;
    tilt.rotation.x = view.lat * DEG;
    clouds.rotation.y = time * 0.006;
    renderer.render(scene, camera);
  }

  let raf = 0;
  let disposed = false;
  function loop(now: number) {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (paused) return;
    if (animate) {
      time += dt;
      // The opening drifts on its own; clouds keep moving during flights.
      if (state.explore || state.index < 0 || state.dive < 1) dirty = true;
    }
    if (!dirty) return;
    dirty = false;
    frame(dt);
  }

  const resizeWatch = new ResizeObserver(resize);
  resizeWatch.observe(canvas);
  resize();
  raf = requestAnimationFrame(loop);

  return {
    /** Stop the loop and free the GPU: the page is leaving (SPA navigation). */
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      resizeWatch.disconnect();
      scene.traverse((node) => {
        const mesh = node as { geometry?: { dispose(): void }; material?: { dispose(): void } | { dispose(): void }[] };
        mesh.geometry?.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material?.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
    set(next: Partial<EarthState>) {
      Object.assign(state, next);
      dirty = true;
    },
    /** Stop rendering while photographs fully cover the canvas. */
    pause(value: boolean) {
      paused = value;
      if (!value) dirty = true;
    },
    /** Screen position of the globe's centre, in CSS pixels. */
    centre() {
      const c = new Vector3(0, 0, 0).project(camera);
      return { x: ((c.x + 1) / 2) * width, y: ((1 - c.y) / 2) * height };
    },
    /** Radius of the globe's outline on screen, in CSS pixels. */
    radius() {
      const d = camera.position.z;
      if (d <= 1) return Math.max(width, height);
      return ((height / 2) * Math.tan(Math.asin(1 / d))) / Math.tan((camera.fov / 2) * DEG);
    },
    /** Index of the visible stop marker closest to a screen point, or -1 if none is within `reach` pixels. */
    nearest(x: number, y: number, reach: number) {
      let best = -1;
      let bestDistance = reach;
      const world = new Vector3();
      stops.forEach((_, i) => {
        markers[i + 1].getWorldPosition(world);
        if (world.z < 0.2) return;
        world.project(camera);
        const distance = Math.hypot(((world.x + 1) / 2) * width - x, ((1 - world.y) / 2) * height - y);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = i;
        }
      });
      return best;
    },
  };
}
