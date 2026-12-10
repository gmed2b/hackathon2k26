import test from 'node:test';
import assert from 'node:assert/strict';
import { recommend } from '../src/recommendation.ts';
import type { Cabin } from '../src/types.ts';

const cabin: Cabin = {
  numero: '7012', pont: 7, type: 'exterieure', capacite: 4,
  animauxAcceptes: false, accessiblePMR: false, serrureConnectee: false,
};

test('explique les critères satisfaits et signale les données absentes', () => {
  const result = recommend([cabin], ['family', 'quiet', 'outside']);
  assert.deepEqual(result.matches[0]?.reasons, ['4 places dans la même cabine', 'Cabine extérieure']);
  assert.deepEqual(result.unavailable.map(item => item.id), ['quiet']);
});

test('exclut les cabines incompatibles avec les besoins PMR ou animaux', () => {
  assert.deepEqual(recommend([cabin], ['outside', 'access']).matches, []);
  assert.deepEqual(recommend([cabin], ['family', 'pet']).matches, []);
});

