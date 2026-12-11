import { useCallback, useEffect } from 'react';
import { useBooking } from '../../stores/bookingStore';
import { crossingKey, useSeaForecastStore, type SeaForecastEntry } from '../../stores/seaForecastStore';
import type { Crossing } from '../../types/api';
import { RETRYABLE } from './seaForecastText';

export interface CrossingForecast {
  crossing: Crossing;
  entry: SeaForecastEntry;
  retry: () => void;
}

/**
 * Prévision de mer de la traversée réservée (null sans traversée dans la réservation). La requête part une fois
 * par traversée ; au retour du réseau, une prévision manquée pour une raison réseau est redemandée.
 */
export function useCrossingForecast(): CrossingForecast | null {
  const crossing = useBooking(s => s.data?.traversee);
  const key = crossing ? crossingKey(crossing) : null;
  const entry = useSeaForecastStore(s => (key !== null && s.key === key ? s.entry : null));
  const loadedKey = useSeaForecastStore(s => s.key);
  const ensure = useSeaForecastStore(s => s.ensure);

  // Aussi quand le store a perdu la traversée (rechargement à chaud du module en développement).
  useEffect(() => {
    ensure(crossing);
  }, [key, loadedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const retry = useCallback(() => ensure(crossing, { force: true }), [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!key) return;
    const onOnline = () => {
      const current = useSeaForecastStore.getState().entry;
      if (current?.status === 'unavailable' && RETRYABLE.includes(current.reason)) retry();
    };
    addEventListener('online', onOnline);
    return () => removeEventListener('online', onOnline);
  }, [key, retry]);

  return crossing ? { crossing, entry: entry ?? { status: 'loading' }, retry } : null;
}
