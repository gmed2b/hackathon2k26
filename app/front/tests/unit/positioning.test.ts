import { describe, expect, it } from 'vitest';
import { factualGuidance, parseLocationCode } from '../../src/features/navigation/positioning';
import { FAC, MSE, MSE_SERVICES } from './navires';

describe('repérage à bord', () => {
  it('lit le format court des QR codes de repère', () => {
    expect(parseLocationCode('FP1:MSE:D7:C7141', MSE)).toEqual({ ok: true, position: { deck: 7, cabin: '7141', source: 'qr' } });
    expect(parseLocationCode('FP1:MSE:D9', MSE)).toEqual({ ok: true, position: { deck: 9, source: 'qr' } });
  });
  it('lit une URL du module (QR ouvert par l’appareil photo)', () => {
    const r = parseLocationCode('https://exemple.test/module/navigation?ship=MSE&at=cabin:8209', MSE);
    expect(r).toEqual({ ok: true, position: { deck: 8, cabin: '8209', source: 'qr' } });
  });
  it('refuse un autre navire, une cabine absente des plans ou un pont incohérent', () => {
    expect(parseLocationCode('FP1:MSO:D7:C7141', MSE).ok).toBe(false);
    expect(parseLocationCode('FP1:MSE:D7:C7999', MSE).ok).toBe(false);
    expect(parseLocationCode('FP1:MSE:D8:C7141', MSE).ok).toBe(false);
    expect(parseLocationCode('n’importe quoi', MSE).ok).toBe(false);
  });
  it('donne des faits vérifiables, sans itinéraire', () => {
    const g = factualGuidance(MSE, { deck: 7, cabin: '7141', source: 'qr' }, { kind: 'cabine', deck: 8, numero: '8209' });
    expect(g.routeAvailable).toBe(false);
    expect(g.markers.map(m => m.role)).toEqual(['depart', 'arrivee']);
    expect(g.facts.join(' ')).toMatch(/Montez de 1 pont/);
    expect(g.facts.join(' ')).toMatch(/Cabines 8101 à 8466/);
  });
  it('pour un service : l’espace du modèle, signalé approximatif tant qu’il n’est pas vérifié', () => {
    const spa = MSE_SERVICES.find(s => s.id === 'wellness-spa')!;
    expect(spa.verified).toBe(false);
    const g = factualGuidance(MSE, { deck: 7, source: 'saisie' }, { kind: 'service', service: spa });
    expect(g.facts.join(' ')).toMatch(/Wellness/i);
    expect(g.facts.join(' ')).toMatch(/emplacement approximatif/);
    expect(g.facts.join(' ')).toMatch(/Montez de 2 ponts/);
    expect(g.markers).toEqual([]);
  });
  it('bâtiment de la démonstration : étages et nom de la salle, sans avant ni arrière', () => {
    const g = factualGuidance(FAC, { deck: 1, cabin: '7213', source: 'saisie' }, { kind: 'cabine', deck: 2, numero: '8014' });
    const text = g.facts.join(' ');
    expect(text).toMatch(/cabine 7213, 1er étage, salle de cours R\+1/);
    expect(text).toMatch(/Montez de 1 étage/);
    expect(text).not.toMatch(/proue|avant du navire/);
  });
});
