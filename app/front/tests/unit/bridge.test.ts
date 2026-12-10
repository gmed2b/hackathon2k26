import { describe, expect, it } from 'vitest';
import { allowedOrigins, parseIncoming, PROTOCOL, resolveTargetOrigin, VERSION } from '../../src/services/host/bridge';

const allowed = ['https://module.example.test', 'https://www.example-host.test'];
const msg = (type: string, payload: unknown) => ({ protocol: PROTOCOL, version: VERSION, type, payload });

describe('pont hôte (postMessage)', () => {
  it('liste blanche : origines bien formées uniquement, plus l’origine du module', () => {
    expect(allowedOrigins('https://a.test, javascript:alert(1), https://b.test/path, http://c.test:8080', 'https://self.test'))
      .toEqual(['https://self.test', 'https://a.test', 'http://c.test:8080']);
  });
  it('ignore toute origine non autorisée', () => {
    expect(parseIncoming(msg('host:cancel', {}), 'https://evil.test', allowed)).toBeNull();
  });
  it('valide strictement le format', () => {
    expect(parseIncoming(msg('host:set-reservation', { reservationId: 'EXEMPLE-001' }), allowed[1], allowed))
      .toEqual({ type: 'host:set-reservation', payload: { reservationId: 'EXEMPLE-001' } });
    expect(parseIncoming(msg('host:set-reservation', { reservationId: '<img onerror=x>' }), allowed[1], allowed)).toBeNull();
    expect(parseIncoming({ ...msg('host:cancel', {}), version: 2 }, allowed[1], allowed)).toBeNull();
    expect(parseIncoming(msg('host:cancel', { extra: 1 }), allowed[1], allowed)).toBeNull();
    expect(parseIncoming(msg('host:unknown', {}), allowed[1], allowed)).toBeNull();
    expect(parseIncoming('texte', allowed[1], allowed)).toBeNull();
  });
  it('origine cible : jamais « * », hostOrigin seulement si autorisée', () => {
    expect(resolveTargetOrigin(new URLSearchParams('hostOrigin=https://evil.test'), allowed, '')).not.toBe('https://evil.test');
    expect(resolveTargetOrigin(new URLSearchParams('hostOrigin=https://www.example-host.test'), allowed, '')).toBe('https://www.example-host.test');
    expect(resolveTargetOrigin(new URLSearchParams(), allowed, 'https://www.example-host.test/checkin')).toBe('https://www.example-host.test');
  });
});
