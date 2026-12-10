import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appliquerLivreeReelle, FLOTTAISON_M, LIVREE } from '../../src/three/livreeReelle';

/** Maquette minimale ayant la structure d'Accueil3D : une scène et un groupe « navire ». */
function fausseVue() {
  const scene = new THREE.Scene();
  const navire = new THREE.Group();
  scene.add(navire);
  const materiau = (name: string) => new THREE.MeshLambertMaterial({ name });
  const coque = new THREE.Group();
  coque.name = 'Coque';
  const carene = new THREE.Mesh(new THREE.BoxGeometry(175, 20, 30), materiau('Coque jaune'));
  carene.position.set(75, 10, 0);
  coque.add(carene);
  const pont = new THREE.Group();
  pont.name = 'Pont_12';
  const cheminee = new THREE.Mesh(new THREE.BoxGeometry(20, 10, 9), materiau('Cheminée'));
  const canot = new THREE.Mesh(new THREE.BoxGeometry(8, 3, 3), materiau('Canot orange'));
  const sol = new THREE.Mesh(new THREE.BoxGeometry(150, 0.2, 20), materiau('Dalle de pont'));
  pont.add(cheminee, canot, sol);
  navire.add(coque, pont);
  return { vue: { scene, navire }, scene, carene, cheminee, canot, sol };
}

describe('livrée réelle de la maquette', () => {
  it('peint la coque et la cheminée par bandes, recolore les canots, laisse le reste', () => {
    const { vue, carene, cheminee, canot, sol } = fausseVue();
    expect(appliquerLivreeReelle(vue, { marquages: false })).toBeTypeOf('function');
    expect((carene.material as THREE.Material).customProgramCacheKey()).toBe('livree-coque');
    expect((cheminee.material as THREE.Material).customProgramCacheKey()).toBe('livree-cheminee');
    expect((canot.material as THREE.MeshLambertMaterial).color.getHexString()).toBe(new THREE.Color(LIVREE.canot).getHexString());
    expect((sol.material as THREE.Material).customProgramCacheKey()).not.toMatch(/^livree/);
  });

  it('garde les mêmes objets matériau (la maquette règle leur opacité)', () => {
    const { vue, carene } = fausseVue();
    const avant = carene.material;
    appliquerLivreeReelle(vue, { marquages: false });
    expect(carene.material).toBe(avant);
  });

  it('ajoute la mer à la flottaison et une lumière, puis les retire', () => {
    const { vue, scene } = fausseVue();
    const avant = scene.children.length;
    const retirer = appliquerLivreeReelle(vue, { marquages: false })!;
    const mer = scene.children.find(o => (o as THREE.Mesh).isMesh) as THREE.Mesh;
    expect(mer.position.y).toBe(FLOTTAISON_M);
    expect(scene.children.some(o => (o as THREE.DirectionalLight).isDirectionalLight)).toBe(true);
    retirer();
    expect(scene.children.length).toBe(avant);
  });

  it('ne touche à rien si la maquette n’a pas la structure attendue', () => {
    expect(appliquerLivreeReelle({})).toBeNull();
    expect(appliquerLivreeReelle(null)).toBeNull();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('peint l’inscription et la tête de Maure quand un canvas est disponible', () => {
    // Contexte 2D minimal (jsdom n'en fournit pas).
    const ctx = {
      canvas: document.createElement('canvas'),
      save() {}, restore() {}, translate() {}, scale() {}, fill() {}, fillText() {},
      measureText: (t: string) => ({ width: t.length * 100 }),
      fillStyle: '', font: '', textBaseline: '',
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    vi.stubGlobal('Path2D', class {});
    const { vue, carene, cheminee } = fausseVue();
    appliquerLivreeReelle(vue);
    expect((carene.material as THREE.Material).customProgramCacheKey()).toBe('livree-coque-marquee');
    expect((cheminee.material as THREE.Material).customProgramCacheKey()).toBe('livree-cheminee-marquee');
    vi.restoreAllMocks();
  });
});
