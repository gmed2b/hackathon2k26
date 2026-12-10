import { describe, expect, it } from 'vitest'
import planFac from '../../data/fac/batiment.json'
import { donneesGuidage, orientationMurs, poseCameraSurPlan, traceParNiveau } from '../src/moteur/guidage-ar'
import { IndexPlan } from '../src/moteur/geometrie'
import { calculerItineraire } from '../src/moteur/itineraire'
import type { Plan } from '../src/plan/types'

const plan = planFac as unknown as Plan

describe('guidage en réalité augmentée', () => {
  it('trouve que le bâtiment de la fac est à angles droits, aligné sur ses axes', () => {
    const mu = orientationMurs(plan)
    expect(mu).not.toBeNull()
    // À 90° près, les murs suivent les axes du plan
    const residu = Math.atan2(Math.sin(4 * mu!), Math.cos(4 * mu!)) / 4
    expect(Math.abs(residu)).toBeLessThan((3 * Math.PI) / 180)
  })

  it('découpe un itinéraire à étages en lignes par niveau', () => {
    const index = new IndexPlan(plan)
    const depart = plan.reperes.find((r) => r.niveau === 'RDC')!.noeud
    const arrivee = plan.lieux.find((l) => index.noeuds.get(l.noeud)!.niveau === 'R2')!
    const it = calculerItineraire(index, depart, arrivee.noeud)!
    const trace = traceParNiveau(it)
    expect(trace.length).toBeGreaterThanOrEqual(2)
    expect(trace[0].niveau).toBe('RDC')
    expect(trace[trace.length - 1].niveau).toBe('R2')
    for (const t of trace) expect(t.points.length).toBeGreaterThanOrEqual(2)
    const d = donneesGuidage(plan, it, arrivee, 'Cabine')
    expect(d.destination.niveau).toBe('R2')
    expect(d.reperes.length).toBe(plan.reperes.length)
    expect(d.espaces.every((e) => trace.some((t) => t.niveau === e.niveau) || e.niveau === 'R2')).toBe(true)
  })

  it('place la caméra devant le panneau grâce à la pose du QR', () => {
    // Panneau tourné vers +x (vers l'est), QR de 12,5 cm ; caméra à 8 côtés (1 m) devant,
    // 2 côtés (25 cm) sur la droite d'une personne qui le regarde, face au panneau
    const r = { x: 10, y: 5, orientation: 0, taille: 0.125 }
    const p = poseCameraSurPlan(r, { devant: 8, lateral: 2, hauteur: 0.5, angle: 0 })
    expect(p.x).toBeCloseTo(11, 6)
    // Face au panneau on regarde vers −x : sa droite est vers −y (y vers le sud)
    expect(p.y).toBeCloseTo(4.75, 6)
    expect(Math.abs(Math.abs(p.cap!) - Math.PI)).toBeLessThan(1e-9)
    expect(p.sigma).toBeLessThan(0.2)
  })

  it('sans orientation ni taille, garde la position du panneau avec une incertitude honnête', () => {
    const sansOrientation = poseCameraSurPlan({ x: 1, y: 2, orientation: null, taille: 0.125 }, { devant: 16, lateral: 0, hauteur: 0, angle: 0.3 })
    expect(sansOrientation).toMatchObject({ x: 1, y: 2, cap: null })
    expect(sansOrientation.sigma).toBeCloseTo(2, 6)
    const sansTaille = poseCameraSurPlan({ x: 1, y: 2, orientation: 0 }, { devant: 16, lateral: 0, hauteur: 0, angle: 0 })
    expect(sansTaille).toMatchObject({ x: 1, y: 2, cap: null, sigma: 0.8 })
  })
})
