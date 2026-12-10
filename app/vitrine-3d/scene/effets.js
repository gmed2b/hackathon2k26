/**
 * Effets de particules :
 * - écume à l'étrave et sillage à la poupe : taches posées à plat sur l'eau,
 *   entraînées vers l'arrière comme si le navire avançait ;
 * - fumée discrète au-dessus de la cheminée : sprites qui montent et dérivent.
 */
import * as THREE from 'three';

/** Tache douce (dégradé radial), éventuellement irrégulière pour l'écume. */
function textureTache(irreguliere) {
  const taille = 128;
  const toile = document.createElement('canvas');
  toile.width = toile.height = taille;
  const g = toile.getContext('2d');
  const tache = (x, y, r, a) => {
    const d = g.createRadialGradient(x, y, 0, x, y, r);
    d.addColorStop(0, `rgba(255,255,255,${a})`);
    d.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = d;
    g.fillRect(0, 0, taille, taille);
  };
  tache(64, 64, 60, irreguliere ? 0.55 : 1);
  if (irreguliere) {
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2 + Math.sin(i * 7.3);
      const r = 14 + ((i * 37) % 22);
      tache(64 + Math.cos(angle) * (20 + (i % 3) * 8), 64 + Math.sin(angle) * (20 + (i % 3) * 8), r, 0.5);
    }
  }
  const texture = new THREE.CanvasTexture(toile);
  texture.needsUpdate = true;
  return texture;
}

const fondu = (age) => {
  const entree = THREE.MathUtils.smoothstep(age, 0, 0.12);
  const sortie = 1 - THREE.MathUtils.smoothstep(age, 0.45, 1);
  return entree * sortie;
};

/** Taches d'écume à plat sur l'eau (géométrie instanciée, un seul appel de dessin). */
class Ecume {
  constructor(nombre, texture) {
    this.n = nombre;
    this.centre = new Float32Array(nombre * 3);
    this.vitesse = new Float32Array(nombre * 3);
    this.taille = new Float32Array(nombre);
    this.alpha = new Float32Array(nombre);
    this.angle = new Float32Array(nombre);
    this.age = new Float32Array(nombre);
    this.vie = new Float32Array(nombre);
    this.taille0 = new Float32Array(nombre);
    this.taille1 = new Float32Array(nombre);
    this.alphaMax = new Float32Array(nombre);
    this.rotation = new Float32Array(nombre);

    const plan = new THREE.PlaneGeometry(1, 1);
    const geometrie = new THREE.InstancedBufferGeometry();
    geometrie.index = plan.index;
    geometrie.setAttribute('position', plan.attributes.position);
    geometrie.setAttribute('uv', plan.attributes.uv);
    const attribut = (tableau, taille) => new THREE.InstancedBufferAttribute(tableau, taille).setUsage(THREE.DynamicDrawUsage);
    geometrie.setAttribute('aCentre', attribut(this.centre, 3));
    geometrie.setAttribute('aTaille', attribut(this.taille, 1));
    geometrie.setAttribute('aAlpha', attribut(this.alpha, 1));
    geometrie.setAttribute('aAngle', attribut(this.angle, 1));
    geometrie.instanceCount = nombre;
    this.geometrie = geometrie;

    this.materiau = new THREE.ShaderMaterial({
      uniforms: { uTexture: { value: texture }, uCouleur: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: /* glsl */ `
        attribute vec3 aCentre;
        attribute float aTaille;
        attribute float aAlpha;
        attribute float aAngle;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          float c = cos(aAngle), s = sin(aAngle);
          vec2 p = mat2(c, -s, s, c) * position.xy * aTaille;
          gl_Position = projectionMatrix * viewMatrix * vec4(aCentre + vec3(p.x, 0.0, p.y), 1.0);
          vUv = uv;
          vAlpha = aAlpha;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTexture;
        uniform vec3 uCouleur;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          float a = texture2D(uTexture, vUv).a * vAlpha;
          if (a < 0.003) discard;
          gl_FragColor = vec4(uCouleur, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      // Couleurs affichées telles quelles, sans l'exposition de la scène.
      toneMapped: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.maille = new THREE.Mesh(geometrie, this.materiau);
    this.maille.frustumCulled = false;
    this.maille.renderOrder = 1;
  }
}

/** Fumée : sprites (points) dont la taille suit la distance. */
class Fumee {
  constructor(nombre, texture) {
    this.n = nombre;
    this.position = new Float32Array(nombre * 3);
    this.vitesse = new Float32Array(nombre * 3);
    this.taille = new Float32Array(nombre);
    this.alpha = new Float32Array(nombre);
    this.age = new Float32Array(nombre);
    this.vie = new Float32Array(nombre);

    const geometrie = new THREE.BufferGeometry();
    const attribut = (tableau, taille) => new THREE.BufferAttribute(tableau, taille).setUsage(THREE.DynamicDrawUsage);
    geometrie.setAttribute('position', attribut(this.position, 3));
    geometrie.setAttribute('aTaille', attribut(this.taille, 1));
    geometrie.setAttribute('aAlpha', attribut(this.alpha, 1));
    this.geometrie = geometrie;

    this.materiau = new THREE.ShaderMaterial({
      uniforms: {
        uTexture: { value: texture },
        uCouleur: { value: new THREE.Color(0.5, 0.5, 0.5) },
        uEchelle: { value: 800 },
      },
      vertexShader: /* glsl */ `
        attribute float aTaille;
        attribute float aAlpha;
        uniform float uEchelle;
        varying float vAlpha;
        void main() {
          vec4 vue = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * vue;
          gl_PointSize = aTaille * uEchelle / max(-vue.z, 1.0);
          vAlpha = aAlpha;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTexture;
        uniform vec3 uCouleur;
        varying float vAlpha;
        void main() {
          float a = texture2D(uTexture, gl_PointCoord).a * vAlpha;
          if (a < 0.003) discard;
          gl_FragColor = vec4(uCouleur, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      // Couleurs affichées telles quelles, sans l'exposition de la scène.
      toneMapped: false,
    });
    this.points = new THREE.Points(geometrie, this.materiau);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
  }
}

export function creerEffets({ scene, navire, parametres, qualite, environnement }) {
  const vitesseEau = parametres.effets.vitesseEauMs;
  const flottaison = navire.flottaison;
  const proueX = flottaison?.proueX ?? navire.longueur / 2;
  const poupeX = flottaison?.poupeX ?? -navire.longueur / 2;
  const demiLargeur = flottaison ? (x) => flottaison.demiLargeur(x) : () => 0;

  const textureEcume = textureTache(true);
  const textureFumee = textureTache(false);
  const ecume = new Ecume(qualite.ecume, textureEcume);
  const fumee = new Fumee(qualite.fumee, textureFumee);
  scene.add(ecume.maille, fumee.points);

  // Plus de la moitié des taches pour l'étrave, le reste pour le sillage.
  const nEtrave = Math.round(ecume.n * 0.55);

  function naitreEcume(i) {
    const e = ecume;
    const k3 = i * 3;
    let vie;
    if (i < nEtrave) {
      // Étrave : l'eau s'ouvre de part et d'autre de la proue et file le long de la coque.
      const cote = i % 2 === 0 ? 1 : -1;
      const recul = Math.random() ** 1.8 * 40;
      const x = proueX - 1 - recul;
      e.centre[k3] = x;
      e.centre[k3 + 1] = 0.12;
      // Décalée de 1 à 3 m : sous l'évasement de la coque, l'écume serait cachée.
      e.centre[k3 + 2] = cote * (demiLargeur(x) + 1 + Math.random() * 2);
      e.vitesse[k3] = -vitesseEau * (0.85 + Math.random() * 0.3);
      e.vitesse[k3 + 2] = cote * (0.8 + Math.random() * 1.6) * (1 - recul / 80);
      vie = 3 + Math.random() * 2.5;
      e.taille0[i] = 2 + Math.random();
      e.taille1[i] = 5 + Math.random() * 4;
      e.alphaMax[i] = 0.75 + Math.random() * 0.2;
    } else {
      // Sillage : brassage des hélices derrière la poupe.
      const cote = i % 2 === 0 ? 1 : -1;
      e.centre[k3] = poupeX + 2 - Math.random() * 4;
      e.centre[k3 + 1] = 0.12;
      e.centre[k3 + 2] = cote * 4.5 + (Math.random() - 0.5) * 5;
      e.vitesse[k3] = -vitesseEau * (0.6 + Math.random() * 0.4);
      e.vitesse[k3 + 2] = (Math.random() - 0.5) * 1.2 + cote * 0.5;
      vie = 10 + Math.random() * 6;
      e.taille0[i] = 2 + Math.random() * 2;
      e.taille1[i] = 7 + Math.random() * 5;
      e.alphaMax[i] = 0.3 + Math.random() * 0.15;
    }
    e.vitesse[k3 + 1] = 0;
    e.vie[i] = vie;
    e.age[i] = 0;
    e.angle[i] = Math.random() * Math.PI * 2;
    e.rotation[i] = (Math.random() - 0.5) * 0.4;
  }

  const sortie = new THREE.Vector3();
  function naitreFumee(i) {
    const f = fumee;
    const k3 = i * 3;
    sortie.copy(navire.sortieFumee).applyMatrix4(navire.racine.matrixWorld);
    f.position[k3] = sortie.x + (Math.random() - 0.5) * 6;
    f.position[k3 + 1] = sortie.y + Math.random();
    f.position[k3 + 2] = sortie.z + (Math.random() - 0.5) * 3;
    // Vent apparent venant de l'avant : la fumée part vers l'arrière.
    f.vitesse[k3] = -(vitesseEau + 1.5) * (0.7 + Math.random() * 0.5);
    f.vitesse[k3 + 1] = 2.5 + Math.random() * 1.2;
    f.vitesse[k3 + 2] = (Math.random() - 0.5) * 0.8;
    f.vie[i] = 6 + Math.random() * 3;
    f.age[i] = 0;
  }

  // Âges de départ échelonnés : l'émission est continue dès la première image.
  for (let i = 0; i < ecume.n; i++) {
    naitreEcume(i);
    ecume.age[i] = Math.random() * ecume.vie[i];
  }
  for (let i = 0; i < fumee.n; i++) {
    naitreFumee(i);
    fumee.age[i] = Math.random() * fumee.vie[i];
  }

  function majEcume(dt) {
    const e = ecume;
    for (let i = 0; i < e.n; i++) {
      e.age[i] += dt;
      if (e.age[i] >= e.vie[i]) naitreEcume(i);
      const k3 = i * 3;
      const t = e.age[i] / e.vie[i];
      e.centre[k3] += e.vitesse[k3] * dt;
      e.centre[k3 + 2] += e.vitesse[k3 + 2] * dt;
      e.vitesse[k3 + 2] *= 1 - 0.35 * dt;
      // L'eau ne traverse pas la coque : elle est repoussée contre le bordé.
      const bord = demiLargeur(e.centre[k3]) + 0.3;
      if (Math.abs(e.centre[k3 + 2]) < bord) e.centre[k3 + 2] = Math.sign(e.centre[k3 + 2] || 1) * bord;
      e.taille[i] = THREE.MathUtils.lerp(e.taille0[i], e.taille1[i], Math.sqrt(t));
      e.alpha[i] = e.alphaMax[i] * fondu(t);
      e.angle[i] += e.rotation[i] * dt;
    }
    const a = e.geometrie.attributes;
    a.aCentre.needsUpdate = a.aTaille.needsUpdate = a.aAlpha.needsUpdate = a.aAngle.needsUpdate = true;
  }

  function majFumee(dt) {
    const f = fumee;
    for (let i = 0; i < f.n; i++) {
      f.age[i] += dt;
      if (f.age[i] >= f.vie[i]) naitreFumee(i);
      const k3 = i * 3;
      const t = f.age[i] / f.vie[i];
      f.position[k3] += f.vitesse[k3] * dt;
      f.position[k3 + 1] += f.vitesse[k3 + 1] * dt;
      f.position[k3 + 2] += f.vitesse[k3 + 2] * dt;
      f.vitesse[k3 + 1] *= 1 - 0.25 * dt;
      f.taille[i] = 2.5 + 11 * Math.sqrt(t);
      f.alpha[i] = 0.08 * fondu(t);
    }
    const a = f.geometrie.attributes;
    a.position.needsUpdate = a.aTaille.needsUpdate = a.aAlpha.needsUpdate = true;
  }

  return {
    maj(dt) {
      majEcume(dt);
      majFumee(dt);
      ecume.materiau.uniforms.uCouleur.value.copy(environnement.ambiance.ecumeCouleur);
      fumee.materiau.uniforms.uCouleur.value.copy(environnement.ambiance.fumeeCouleur);
    },
    /** Taille des sprites de fumée en pixels : dépend de la hauteur de l'image et du champ. */
    redimensionner(hauteurPixels, fovDeg) {
      fumee.materiau.uniforms.uEchelle.value = hauteurPixels / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
    },
    liberer() {
      scene.remove(ecume.maille, fumee.points);
      ecume.geometrie.dispose();
      ecume.materiau.dispose();
      fumee.geometrie.dispose();
      fumee.materiau.dispose();
      textureEcume.dispose();
      textureFumee.dispose();
    },
  };
}
