import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react';
import { hasWebGL } from '../three/webgl';

/**
 * Vue immersive d'une photo de cabine : la photo est plaquée à l'intérieur d'un
 * cylindre (ou d'une sphère complète si c'est un vrai panorama 360° équirectangulaire,
 * largeur = 2 × hauteur) et le passager tourne le regard en faisant glisser.
 *
 * Avec une photo classique, le champ est limité à ce que la photo montre :
 * rien n'est inventé au-delà de ses bords. Sans WebGL, la photo est affichée à plat.
 */
interface Controls {
  yaw: number; pitch: number; fov: number;
  velocity: number;
  /** Balancement d'accroche jusqu'à la première interaction. */
  idle: boolean;
}

const DEG = Math.PI / 180;
const FOV_MIN = 32;
const FOV_MAX = 62;

export function CabinPanorama({ src, alt }: { src: string; alt: string }) {
  const host = useRef<HTMLDivElement>(null);
  const controls = useRef<Controls>({ yaw: 0, pitch: 0, fov: 54, velocity: 0, idle: true });
  const [mode, setMode] = useState<'loading' | '3d' | 'flat'>('loading');
  const [full, setFull] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    if (!hasWebGL()) { setMode('flat'); return; }
    let disposed = false;
    let cleanup = () => {};
    setMode('loading');
    controls.current = { yaw: 0, pitch: 0, fov: 54, velocity: 0, idle: true };
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    (async () => {
      const THREE = await import('three');
      let texture: import('three').Texture;
      try {
        texture = await new THREE.TextureLoader().loadAsync(src);
      } catch {
        if (!disposed) setMode('flat');
        return;
      }
      if (disposed) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;

      const image = texture.image as { width: number; height: number };
      const ratio = image.width / image.height;
      const sphere = Math.abs(ratio - 2) < 0.03;
      setFull(sphere);

      const R = 10;
      // Arc couvert par une photo classique : assez large pour « tourner la tête », sans trop déformer.
      const arc = Math.min(ratio * 1.3, 3.6);
      const height = (R * arc) / ratio;
      const geometry = sphere
        ? new THREE.SphereGeometry(R, 64, 40)
        : new THREE.CylinderGeometry(R, R, height, 72, 1, true, Math.PI - arc / 2, arc);
      geometry.scale(-1, 1, 1); // faces vers l'intérieur, image non inversée

      let renderer: import('three').WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true });
      } catch {
        setMode('flat');
        return;
      }
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#0a0f2e');
      scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture })));
      const camera = new THREE.PerspectiveCamera(54, 1, 0.1, 100);
      const canvas = renderer.domElement;
      canvas.className = 'fp-pano__canvas';
      el.prepend(canvas);

      const resize = () => {
        const { clientWidth: w, clientHeight: h } = el;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
      };
      const observer = new ResizeObserver(resize);
      observer.observe(el);
      resize();

      const clamp = (c: Controls) => {
        if (sphere) {
          c.fov = Math.min(Math.max(c.fov, FOV_MIN), 80);
          c.pitch = Math.min(Math.max(c.pitch, -80 * DEG), 80 * DEG);
          return;
        }
        const halfV = Math.atan(height / 2 / R);
        c.fov = Math.min(Math.max(c.fov, FOV_MIN), Math.min(FOV_MAX, (2 * halfV) / DEG - 3));
        const vHalf = (c.fov / 2) * DEG;
        const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
        const yawMax = Math.max(0, arc / 2 - hHalf - 0.02);
        const pitchMax = Math.max(0, halfV - vHalf - 0.03);
        c.yaw = Math.min(Math.max(c.yaw, -yawMax), yawMax);
        c.pitch = Math.min(Math.max(c.pitch, -pitchMax), pitchMax);
        return yawMax;
      };

      let frame = 0;
      const start = performance.now();
      const loop = (now: number) => {
        frame = requestAnimationFrame(loop);
        const c = controls.current;
        if (c.idle && !reduced) {
          const sway = sphere ? 0.5 : (clamp({ ...c, yaw: 9 }) ?? 0);
          c.yaw = Math.sin((now - start) / 2600) * sway * 0.7;
        } else if (Math.abs(c.velocity) > 0.0002) {
          c.yaw += c.velocity;
          c.velocity *= 0.92;
        }
        clamp(c);
        camera.fov = c.fov;
        camera.updateProjectionMatrix();
        const cp = Math.cos(c.pitch);
        camera.lookAt(-Math.sin(c.yaw) * cp, Math.sin(c.pitch), -Math.cos(c.yaw) * cp);
        renderer.render(scene, camera);
      };
      frame = requestAnimationFrame(loop);

      let drag: { x: number; y: number } | null = null;
      const down = (e: PointerEvent) => {
        drag = { x: e.clientX, y: e.clientY };
        controls.current.idle = false;
        controls.current.velocity = 0;
        canvas.setPointerCapture(e.pointerId);
      };
      const move = (e: PointerEvent) => {
        if (!drag) return;
        const c = controls.current;
        const perPixel = (c.fov * DEG) / el.clientHeight;
        const dYaw = (e.clientX - drag.x) * perPixel;
        c.yaw += dYaw;
        c.pitch += (e.clientY - drag.y) * perPixel;
        c.velocity = dYaw;
        drag = { x: e.clientX, y: e.clientY };
      };
      const up = () => { drag = null; };
      const wheel = (e: WheelEvent) => {
        e.preventDefault();
        controls.current.idle = false;
        controls.current.fov += e.deltaY * 0.03;
      };
      canvas.addEventListener('pointerdown', down);
      canvas.addEventListener('pointermove', move);
      canvas.addEventListener('pointerup', up);
      canvas.addEventListener('pointercancel', up);
      canvas.addEventListener('wheel', wheel, { passive: false });
      setMode('3d');

      cleanup = () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
        canvas.remove();
        geometry.dispose();
        texture.dispose();
        renderer.dispose();
      };
      if (disposed) cleanup();
    })();

    return () => { disposed = true; cleanup(); };
  }, [src]);

  const nudge = (yaw: number, fov = 0) => {
    const c = controls.current;
    c.idle = false;
    c.velocity = yaw * 0.012;
    c.fov += fov;
  };
  const onKey = (e: React.KeyboardEvent) => {
    const c = controls.current;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => nudge(1), ArrowRight: () => nudge(-1),
      ArrowUp: () => { c.idle = false; c.pitch += 0.04; }, ArrowDown: () => { c.idle = false; c.pitch -= 0.04; },
      '+': () => nudge(0, -5), '-': () => nudge(0, 5),
    };
    const action = actions[e.key];
    if (action) { e.preventDefault(); action(); }
  };

  return <div className="fp-pano" ref={host} data-mode={mode} tabIndex={0} role="group" onKeyDown={onKey}
    aria-label={`${alt}. Faites glisser ou utilisez les flèches pour regarder autour de vous.`}>
    {mode !== '3d' && <img className="fp-pano__flat" src={src} alt={alt} />}
    {mode === 'loading' && <p className="fp-pano__hint" role="status">Chargement de la vue…</p>}
    {mode === '3d' && <>
      <p className="fp-pano__hint" aria-hidden>{full ? 'Vue 360° · faites glisser pour tourner' : 'Faites glisser pour regarder autour de vous'}</p>
      <div className="fp-pano__tools">
        <button type="button" onClick={() => nudge(1)} aria-label="Regarder à gauche"><ChevronLeft aria-hidden /></button>
        <button type="button" onClick={() => nudge(-1)} aria-label="Regarder à droite"><ChevronRight aria-hidden /></button>
        <button type="button" onClick={() => nudge(0, -6)} aria-label="Zoomer"><Plus aria-hidden /></button>
        <button type="button" onClick={() => nudge(0, 6)} aria-label="Dézoomer"><Minus aria-hidden /></button>
      </div>
    </>}
  </div>;
}
