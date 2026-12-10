import { describe, expect, it } from 'vitest';
import { hrefFor, readRuntime, routeFromLocation } from '../../src/app/runtime';
import { moduleDirectory } from '../../src/app/paths';

const loc = (href: string) => {
  const u = new URL(href);
  return { href: u.href, pathname: u.pathname, hash: u.hash, search: u.search };
};

describe('routes et paramètres d’intégration', () => {
  it('routes proposées en chemin ou en hash', () => {
    expect(routeFromLocation(loc('https://x.test/module/booking'))).toBe('booking');
    expect(routeFromLocation(loc('https://x.test/module/?a=1#/explore'))).toBe('explore');
    expect(routeFromLocation(loc('https://x.test/module/'))).toBe('home');
  });
  it('mode intégré et identifiant de réservation validé', () => {
    const r = readRuntime(loc('https://x.test/module/booking?reservationId=EXEMPLE-001&embedded=true'));
    expect([r.route, r.embedded, r.reservationId]).toEqual(['booking', true, 'EXEMPLE-001']);
    expect(readRuntime(loc('https://x.test/module/booking?reservationId=%3Cscript%3E')).reservationId).toBe('DEMO-PLAN-001');
  });
  it('les liens internes conservent les paramètres d’intégration', () => {
    expect(hrefFor('navigation', {}, loc('https://x.test/module/booking?embedded=true&reservationId=A1'))).toBe('/module/navigation?embedded=true&reservationId=A1');
    expect(hrefFor('booking', { mock: 'conflit' }, loc('https://x.test/module/?embedded=true#/explore'))).toBe('?embedded=true&mock=conflit#/booking');
  });
  it('dossier du module quelle que soit la route', () => {
    for (const p of ['/module/', '/module', '/module/index.html', '/module/booking', '/module/navigation/']) expect(moduleDirectory(p)).toBe('/module/');
  });
});
