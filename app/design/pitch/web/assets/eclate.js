// Couverture : le Mega Serena s'éclate pont par pont, en boucle lente, derrière le titre.
// Modèle : app/data/navire/mega-serena-accueil.glb (un nœud « Pont_N » par pont, un nœud « Coque », meshopt).
// Couleurs « maquette » reprises de front/src/three/maquette/accueil3d.ts.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const COULEURS = {
  'Coque jaune': '#FFE600', 'Carène antifouling': '#2B3170', 'Cheminée': '#FFE600', 'Peinture blanche': '#FFFFFF',
  'Dalle de pont': '#E3E7F3', 'Pont extérieur': '#CDD5E8', 'Cloison cabine': '#8E98D8', 'Moquette': '#3A4189',
  'Literie': '#FFFFFF', 'Couverture': '#3A4189', 'Bloc sanitaire': '#F1F3F8', 'Hall et escalier': '#FFE94A',
  'Espace public': '#CFE9DA', 'Acier gris': '#9EA4C0', 'Noir mat': '#1C2050', 'Hublot': '#2B3160', 'Vitrage': '#33407A',
  'Rambarde': '#C4C9DF', 'Canot orange': '#FF7F1F', 'Garage poisson': '#2E9E5B', 'Garage étoile': '#E0452B', 'Garage hippocampe': '#1C7CC4',
  peinture_jaune: '#FFE600', antifouling: '#2B3170', peinture_blanche: '#FFFFFF', cloison_creme: '#8E98D8', moquette_bleue: '#3A4189',
  moquette_grise: '#E3E7F3', lino_gris: '#E3E7F3', lino_bleu: '#DCE3F5', marbre_blanc: '#FFE94A', parquet: '#CFE9DA',
  moquette_rouge: '#CFE9DA', moquette_beige: '#CFE9DA', carrelage_blanc: '#E6F2EA', carrelage_gris: '#E3E7F3', sol_teck: '#CDD5E8',
  sol_resine_vert: '#CDD5E8', sol_garage: '#D5D9E6', peinture_verte: '#2E9E5B', peinture_rouge: '#E0452B', peinture_bleue: '#1C7CC4',
  stratifie_blanc: '#FFFFFF', vitrage_exterieur: '#33407A',
};
const ECART = 13;          // m entre deux ponts une fois éclaté
const CYCLE = 16;          // s : assemblé → éclaté → tenue → rassemblé
const lisse = (t) => t * t * (3 - 2 * t);
const borne = (x) => Math.min(1, Math.max(0, x));

export async function monterEclate(hote) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  hote.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a4189, 1.6));
  const soleil = new THREE.DirectionalLight(0xfff3e0, 2.2); soleil.position.set(-120, 200, 140); scene.add(soleil);
  const contre = new THREE.DirectionalLight(0xffed00, 0.9); contre.position.set(160, 60, -180); scene.add(contre);

  const camera = new THREE.PerspectiveCamera(26, 1, 1, 5000);
  const navire = new THREE.Group(); scene.add(navire);

  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(new URL('modele/mega-serena-accueil.glb', import.meta.url).href);

  const recolorer = (noeud) => {
    const mats = [];
    noeud.traverse((o) => {
      if (!o.isMesh) return;
      const src = Array.isArray(o.material) ? o.material : [o.material];
      const neufs = src.map((s) => {
        const vitre = /vitrage|hublot/i.test(s.name);
        const m = new THREE.MeshStandardMaterial({
          color: COULEURS[s.name] ?? s.color ?? 0xffffff, map: s.map ?? null, side: s.side,
          roughness: vitre ? 0.2 : 0.8, metalness: vitre ? 0.25 : 0, flatShading: true, transparent: true,
        });
        if (s.map) m.color.set(0xffffff);
        mats.push(m); return m;
      });
      o.material = Array.isArray(o.material) ? neufs : neufs[0];
    });
    return mats;
  };

  let coque = null; const ponts = [];
  for (const n of [...gltf.scene.children]) {
    const numero = Number(n.userData?.pont);
    if (n.name === 'Coque') coque = { n, mats: recolorer(n) };
    else if (/^Pont_\d+$/.test(n.name) && Number.isFinite(numero)) {
      for (const g of n.children) {
        recolorer(g);
        if (/_(cabines|cloisons)$/.test(g.name)) { const alt = Number(n.userData.altitude_m) || 0; g.scale.y = 0.5; g.position.y = alt * 0.5; }
      }
      ponts.push({ n, numero });
    } else recolorer(n);
    navire.add(n);
  }
  ponts.sort((a, b) => a.numero - b.numero);

  // Centrer le navire et cadrer en trois quarts arrière, légèrement plongeant.
  const boite = new THREE.Box3().setFromObject(navire);
  const centre = boite.getCenter(new THREE.Vector3()); const taille = boite.getSize(new THREE.Vector3());
  navire.position.sub(centre);
  const hauteurEclatee = taille.y + ECART * (ponts.length - 1);
  const rayon = Math.max(taille.x, taille.z) * 1.55;

  const redimensionner = () => {
    const w = hote.clientWidth, h = hote.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  new ResizeObserver(redimensionner).observe(hote); redimensionner();

  let actif = false, t0 = performance.now();
  const image = (maintenant) => {
    if (!actif) return;
    requestAnimationFrame(image);
    const t = ((maintenant - t0) / 1000) % CYCLE;
    // 0–1,6 s assemblé · 1,6–5 s éclatement (en escalier) · 5–12 s tenue · 12–15 s rassemblement · 15–16 s assemblé
    const ouverture = t < 1.6 ? 0 : t < 5 ? (t - 1.6) / 3.4 : t < 12 ? 1 : t < 15 ? 1 - (t - 12) / 3 : 0;
    ponts.forEach((p, i) => {
      const k = lisse(borne(ouverture * 1.6 - (i / ponts.length) * 0.6));
      p.n.position.y = k * ECART * i;
    });
    if (coque) {
      const o = 1 - lisse(borne(ouverture * 3));
      coque.n.visible = o > 0.01;
      for (const m of coque.mats) { m.opacity = o; m.depthWrite = o > 0.98; }
    }
    // Lent travelling circulaire et respiration verticale.
    const a = -2.35 + Math.sin((maintenant - t0) / 1000 * 0.06) * 0.35;
    const hautCible = (hauteurEclatee * 0.5) * lisse(borne(ouverture));
    const recul = rayon * (1 + 0.55 * lisse(borne(ouverture)));
    camera.position.set(Math.cos(a) * recul, recul * 0.5 + hautCible * 0.5, Math.sin(a) * recul);
    camera.lookAt(0, hautCible * 0.55 - taille.y * 0.05, 0);
    navire.position.y = -centre.y + Math.sin((maintenant - t0) / 1000 * 0.8) * 0.6;
    renderer.render(scene, camera);
  };
  return {
    jouer() { if (actif) return; actif = true; t0 = performance.now(); requestAnimationFrame(image); },
    pause() { actif = false; },
  };
}
