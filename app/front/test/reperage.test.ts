import { describe, expect, it } from 'vitest'
import plan from '../../data/fac/batiment.json'
import type { Plan } from '../src/plan/types'
import { IndexPlan } from '../src/moteur/geometrie'
import { calculerItineraire, capItineraire, progression } from '../src/moteur/itineraire'
import { Reperage } from '../src/moteur/reperage'
import { simulerParcours } from '../src/moteur/simulateur'

const P = plan as unknown as Plan
const index = new IndexPlan(P)

function rejouer(depart: string, arrivee: string, opt: Parameters<typeof calculerItineraire>[3], graine: number) {
  const it = calculerItineraire(index, depart, arrivee, opt)!
  const sim = simulerParcours(index, it, { graine, rotationCapteurs: graine * 0.77 })
  const rep = new Reperage(P, { graine })
  rep.capDepart = (x, y, n) => capItineraire(it, n, x, y)
  const erreurs: number[] = []
  let iv = 0
  for (const { msg } of sim.evenements) {
    rep.recevoir(msg)
    if (msg.t === 'pas' || msg.t === 'altitude') {
      while (iv < sim.verite.length - 1 && sim.verite[iv + 1].t <= msg.ts) iv++
      const v = sim.verite[iv]
      const e = rep.estimation
      if (e && v && Math.abs(v.t - msg.ts) < 1) erreurs.push(e.niveau === v.niveau ? Math.hypot(e.x - v.x, e.y - v.y) : 99)
    }
  }
  const fin = sim.verite[sim.verite.length - 1]
  const e = rep.estimation!
  return { it, rep, erreurs, fin, e, erreurFinale: Math.hypot(e.x - fin.x, e.y - fin.y) }
}

describe('itinéraire', () => {
  it('relie le garage (entrée) à la cabine (salle du conseil)', () => {
    const it = calculerItineraire(index, 'rdc-entree', 'r1-salle-conseil')!
    expect(it.noeuds[0]).toBe('rdc-entree')
    expect(it.noeuds.at(-1)).toBe('r1-salle-conseil')
    expect(it.manoeuvres.at(-1)!.type).toBe('arrivee')
  })
  it('évite les escaliers en mobilité réduite', () => {
    const it = calculerItineraire(index, 'rdc-entree', 'r2-salle-1', { sansEscalier: true })!
    expect(it.troncons.every((t) => t.liaison.mode !== 'escalier')).toBe(true)
  })
  it('situe une position sur l’itinéraire', () => {
    const it = calculerItineraire(index, 'rdc-entree', 'r1-salle-conseil')!
    const t = it.troncons[1]
    const p = progression(it, t.de.niveau, (t.de.x + t.a.x) / 2, (t.de.y + t.a.y) / 2)
    expect(p.ecart).toBeLessThan(0.01)
    expect(p.abscisse).toBeGreaterThan(t.abscisse)
  })
})

describe('repérage simulé (pas + baromètre + plan)', () => {
  const cas: [string, string, Parameters<typeof calculerItineraire>[3]][] = [
    ['rdc-entree', 'r1-salle-conseil', {}],
    ['rdc-entree', 'r1-salle-conseil', { sansAscenseur: true }],
    ['rdc-entree', 'r2-grande-salle', { sansAscenseur: true }],
    ['rdc-entree', 'rdc-amphi', {}],
  ]
  for (const [a, b, opt] of cas) {
    it(`${a} → ${b} ${opt?.sansAscenseur ? '(escaliers)' : ''}`, () => {
      const resultats = [1, 2, 3, 4, 5].map((g) => rejouer(a, b, opt, g))
      for (const r of resultats) {
        expect(r.e.niveau).toBe(r.fin.niveau)
      }
      const finales = resultats.map((r) => r.erreurFinale).sort((x, y) => x - y)
      const toutes = resultats.flatMap((r) => r.erreurs).sort((x, y) => x - y)
      const mediane = toutes[Math.floor(toutes.length / 2)]
      const p90 = toutes[Math.floor(toutes.length * 0.9)]
      console.log(`${a} → ${b}${opt?.sansAscenseur ? ' (escaliers)' : ''} : ${resultats[0].it.longueur.toFixed(0)} m, erreur médiane ${mediane.toFixed(2)} m, 90 % < ${p90.toFixed(2)} m, finale ${finales.map((f) => f.toFixed(1)).join(' / ')} m`)
      expect(finales[2]).toBeLessThan(3)
      expect(mediane).toBeLessThan(3)
    })
  }
})
