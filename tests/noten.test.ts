import { describe, expect, it } from 'vitest';
import { arrange, readPart, STUECKE, TOKEN } from '../src/audio/noten.ts';

describe('Noten', () => {
  const parts = STUECKE.flatMap((s) => Object.entries(s.parts).map(([k, text]) => ({ name: `${s.name} ${k}`, text, s })));

  it.each(parts)('$name geht in jedem Takt auf', ({ text, s }) => {
    expect(text.replace(TOKEN, '').trim()).toBe('');
    const p = readPart(text, s.key);
    p.bars.forEach((b, i) => expect(b, `Takt ${i + 1}`).toBe(s.bar));
    expect(p.length % (s.bar * 8)).toBe(0);
    expect(p.chords[0].at).toBe(0);
  });

  it.each(parts)('$name reibt sich auf betonten Zeiten nicht', ({ text, s }) => {
    const p = readPart(text, s.key);
    for (const n of p.notes) {
      if (n.at % s.bar !== 0 || n.len < 2) continue;
      const c = p.chords.findLast((x) => x.at <= n.at)!;
      const step = (n.midi - c.root + 120) % 12;
      // Eine kleine Sekunde über einem Akkordton klingt falsch, alles andere ist Farbe.
      const clash = c.tones.some((t) => (step - t + 12) % 12 === 1);
      expect(clash, `Takt ${n.at / s.bar + 1}, Ton ${n.midi}`).toBe(false);
    }
  });

  it.each(STUECKE)('$name bleibt in spielbaren Lagen', (s) => {
    const { tones, length } = arrange(s);
    const minutes = length / s.tempo;
    expect(minutes).toBeGreaterThan(1);
    expect(minutes).toBeLessThan(3.6);
    for (const t of tones) {
      expect(t.len).toBeGreaterThan(0);
      expect(t.vel).toBeGreaterThan(0);
      expect(t.vel).toBeLessThanOrEqual(1);
      if (t.voice === 'lead' || t.voice === 'second') expect(t.midi).toBeGreaterThanOrEqual(48);
      if (t.voice === 'lead') expect(t.midi).toBeLessThanOrEqual(84);
      if (t.voice === 'bass') expect(t.midi, `${s.name} Bass`).toBeLessThanOrEqual(52);
      if (t.voice === 'bass') expect(t.midi, `${s.name} Bass`).toBeGreaterThanOrEqual(24);
      if (t.voice === 'chords' || t.voice === 'arp') expect(t.midi).toBeGreaterThanOrEqual(45);
    }
  });
});
