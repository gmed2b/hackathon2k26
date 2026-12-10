/**
 * Mer animée : objet Water de three (reflet du ciel et du navire), avec une
 * texture de vagues générée ici, sans fichier à télécharger.
 */
import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';

/** Générateur pseudo-aléatoire reproductible (mêmes vagues à chaque chargement). */
function aleatoire(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Carte de normales de vagues, répétable sans couture : le relief est une
 * somme de sinusoïdes dont les fréquences sont des nombres entiers de cycles
 * par tuile.
 */
function textureVagues(taille = 256, graine = 7) {
  const hasard = aleatoire(graine);
  const ondes = [];
  while (ondes.length < 28) {
    const angle = hasard() * Math.PI * 2;
    const frequence = 2 + Math.floor(hasard() ** 2 * 22);
    const kx = Math.round(Math.cos(angle) * frequence);
    const ky = Math.round(Math.sin(angle) * frequence);
    if (kx === 0 && ky === 0) continue;
    ondes.push({ kx, ky, amplitude: 1 / Math.hypot(kx, ky) ** 1.2, phase: hasard() * Math.PI * 2 });
  }

  const relief = new Float32Array(taille * taille);
  const w = (2 * Math.PI) / taille;
  for (let y = 0; y < taille; y++) {
    for (let x = 0; x < taille; x++) {
      let h = 0;
      for (const o of ondes) h += o.amplitude * Math.sin(w * (o.kx * x + o.ky * y) + o.phase);
      relief[y * taille + x] = h;
    }
  }

  const pixels = new Uint8Array(taille * taille * 4);
  // Pente des vagues : plus petit = mer plus calme, reflets plus nets.
  const force = taille / 40;
  const n = new THREE.Vector3();
  for (let y = 0; y < taille; y++) {
    for (let x = 0; x < taille; x++) {
      const h = (i, j) => relief[((j + taille) % taille) * taille + ((i + taille) % taille)];
      n.set(-(h(x + 1, y) - h(x - 1, y)) * force, -(h(x, y + 1) - h(x, y - 1)) * force, 1).normalize();
      const i = (y * taille + x) * 4;
      pixels[i] = (n.x * 0.5 + 0.5) * 255;
      pixels[i + 1] = (n.y * 0.5 + 0.5) * 255;
      pixels[i + 2] = (n.z * 0.5 + 0.5) * 255;
      pixels[i + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(pixels, taille, taille, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function creerMer({ scene, parametres, qualite, environnement }) {
  const geometrie = new THREE.PlaneGeometry(20000, 20000);
  const eau = new Water(geometrie, {
    textureWidth: qualite.reflet,
    textureHeight: qualite.reflet,
    waterNormals: textureVagues(),
    sunDirection: environnement.directionSoleil.clone(),
    sunColor: environnement.ambiance.merReflet,
    waterColor: environnement.ambiance.merCouleur,
    distortionScale: parametres.mer.distorsion,
    fog: false,
  });
  eau.rotation.x = -Math.PI / 2;
  eau.material.uniforms.size.value = parametres.mer.tailleVagues;
  scene.add(eau);

  const u = eau.material.uniforms;
  return {
    eau,
    maj(dt) {
      u.time.value += dt * parametres.mer.vitesseVagues;
      // La mer suit l'ambiance : couleur, reflet et direction du soleil.
      u.sunDirection.value.copy(environnement.directionSoleil);
      u.sunColor.value.copy(environnement.ambiance.merReflet);
      u.waterColor.value.copy(environnement.ambiance.merCouleur);
    },
    liberer() {
      u.normalSampler.value.dispose();
      u.mirrorSampler.value.dispose();
      eau.material.dispose();
      geometrie.dispose();
    },
  };
}
