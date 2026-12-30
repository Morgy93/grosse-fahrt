/** Runde Teilstriche, die den ganzen Bereich abdecken. */
export function striche(min: number, max: number, count = 4): number[] {
  if (!(max > min)) max = min + 1;
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = mag * ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10);
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v < max + step * 0.999; v += step) out.push(Math.abs(v) < step / 1e6 ? 0 : v);
  return out;
}

/** Höchstens `n` Marken auf der Zeitachse, in runden Jahresabständen. */
export function jahre(first: number, last: number, n: number): number[] {
  const step = [1, 2, 5, 10, 20, 25, 50].find((s) => (last - first) / s <= n) ?? 100;
  const out: number[] = [];
  for (let y = Math.ceil(first / step) * step; y <= last; y += step) out.push(y);
  return out;
}

/** An der Achse stehen glatte Werte, da stört die Null hinter dem Komma. */
export const runde = (t: string): string => t.replace(/,0(?!\d)/, '');
