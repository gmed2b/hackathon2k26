/** Mise en forme française (nombres, dates, durées). */

export const nombre = (n: number, decimales = 0): string =>
  n.toLocaleString('fr-FR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });

export function dateCourte(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function duree(secondes: number): string {
  const m = Math.floor(secondes / 60);
  const s = Math.round(secondes % 60);
  if (m === 0) return `${s} s`;
  return s ? `${m} min ${String(s).padStart(2, '0')} s` : `${m} min`;
}

export const metres = (m: number): string => `${nombre(m, m < 10 ? 1 : 0)} m`;

export const pluriel = (n: number, mot: string, motPluriel = `${mot}s`): string => `${nombre(n)} ${n > 1 ? motPluriel : mot}`;
