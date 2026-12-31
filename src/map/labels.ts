import type { Insets, Lens } from './view.ts';
import { yOf } from './geo.ts';
import { seaward } from '../sim/routes.ts';
import { MAP_FONT } from './print.ts';

/** Was die Karte über einen Hafen wissen muss. */
export interface PortMark {
  index: number;
  name: string;
  lon: number;
  lat: number;
  size: number;
  /** Darf angelaufen werden. */
  open: boolean;
  /** Eigenes Kontor. */
  office: boolean;
  /** Streik, Sperre oder Eis. */
  shut: '' | 'streik' | 'eis';
  /** Eigene Schiffe im Hafen. */
  ships: number;
  /** Kleine Zusatzzeile unter dem Namen, etwa die Fracht zum gewählten Schiff. */
  note: string;
  tone: '' | 'gut' | 'mau' | 'schlecht' | 'halt';
  /** Vorrang der Zusatzzeile bei Platzmangel, 0 bis 1. */
  pull?: number;
}

type Side = 'r' | 'l' | 'o' | 'u';
interface Entry {
  mark: PortMark;
  x: number;
  y: number;
  el: HTMLDivElement;
  dot: HTMLElement;
  name: HTMLElement;
  note: HTMLElement;
  width: number;
  noteWidth: number;
  sides: Side[];
  side: Side | '';
  box: [number, number, number, number] | null;
  sx: number;
  sy: number;
  seen: boolean;
  key: string;
}

const LINE = 16;

/** Hafennamen über der Karte. Bei Platzmangel gewinnt der wichtigere Ort. */
export class Labels {
  readonly root: HTMLDivElement;
  private list: Entry[] = [];
  private pen: CanvasRenderingContext2D;
  selected = -1;
  hovered = -1;

  constructor(host: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'haefen';
    this.root.setAttribute('aria-hidden', 'true');
    host.append(this.root);
    this.pen = document.createElement('canvas').getContext('2d')!;
  }

  private measure(text: string, px: number, weight: number): number {
    this.pen.font = `${weight} ${px}px ${MAP_FONT}`;
    return this.pen.measureText(text).width;
  }

  /** Nach dem Laden der Schrift stimmen die Breiten nicht mehr. */
  remeasure(): void {
    for (const e of this.list) {
      e.width = this.measure(e.mark.name, 14.5, 620);
      e.noteWidth = e.mark.note ? this.measure(e.mark.note, 12.5, 620) + 10 : 0;
    }
  }

  set(marks: readonly PortMark[]): void {
    for (const m of marks) {
      let e = this.list[m.index];
      if (!e) {
        const el = document.createElement('div');
        el.innerHTML = '<i></i><span><b></b><em></em></span>';
        this.root.append(el);
        const [dx, dy] = seaward(m.index);
        const dirs: [Side, number][] = [['r', -dx], ['l', dx], ['o', -dy * 0.8 - 0.25], ['u', dy * 0.8 - 0.2]];
        e = {
          mark: m, x: m.lon, y: yOf(m.lat), el, dot: el.children[0] as HTMLElement, name: el.querySelector('b')!, note: el.querySelector('em')!, width: 0, noteWidth: 0,
          sides: dirs.sort((a, b) => b[1] - a[1]).map((d) => d[0]), side: '', box: null, sx: 0, sy: 0, seen: false, key: '',
        };
        this.list[m.index] = e;
      }
      const key = [m.name, m.open, m.office, m.shut, m.ships, m.note, m.tone, m.size.toFixed(1)].join('|');
      e.mark = m;
      if (key === e.key) continue;
      e.key = key;
      e.name.textContent = m.name;
      e.note.textContent = m.note;
      e.width = this.measure(m.name, 14.5, 620);
      e.noteWidth = m.note ? this.measure(m.note, 12.5, 620) + 10 : 0;
      e.side = '';
    }
  }

  private weight(e: Entry): number {
    const m = e.mark;
    return (m.index === this.selected ? 2000 : 0) + (m.index === this.hovered ? 1500 : 0) + (m.note ? 400 + (m.pull ?? 0) * 260 : 0) + (m.office ? 500 : 0) + (m.ships ? 320 : 0) + (m.open ? 120 : 0) + m.size * 25;
  }

  place(lens: Lens, close: number, frame: Insets): void {
    const edge = [frame.left + 10, frame.top + 10, lens.w - frame.right - 10, lens.h - frame.bottom - 10];
    const taken: [number, number, number, number][] = [];
    const order = this.list.filter(Boolean).sort((a, b) => this.weight(b) - this.weight(a));
    const dots: { box: [number, number, number, number]; e: Entry }[] = [];
    const flag = 0.75 + close * 0.75;
    for (const e of order) {
      const gx = lens.near(e.x);
      e.sx = lens.sx(gx, e.y);
      e.sy = lens.sy(e.y);
      e.seen = e.sx > -60 && e.sx < lens.w + 60 && e.sy > -30 && e.sy < lens.h + 30;
      if (!e.seen) continue;
      const r = this.radius(e, close);
      // Platz für die Flagge am eigenen Kontor
      if (e.mark.office) taken.push([e.sx - 1, e.sy - 36 * flag, e.sx + 20 * flag, e.sy - 13 * flag]);
      if (e.mark.open || e.mark.size > 2.4) dots.push({ box: [e.sx - r, e.sy - r, e.sx + r, e.sy + r], e });
    }
    for (const e of order) {
      if (!e.seen) {
        if (e.el.style.display !== 'none') e.el.style.display = 'none';
        e.box = null;
        continue;
      }
      const m = e.mark;
      const r = this.radius(e, close);
      const w = Math.max(e.width, e.noteWidth) + 4;
      const h = LINE + (m.note ? 15 : 0);
      const must = m.index === this.selected || m.index === this.hovered;
      let side: Side | '' = '';
      let box: [number, number, number, number] | null = null;
      if (must || m.open || m.note || m.size > 2.2 || close > 0.4) {
        const sides = e.side ? [e.side, ...e.sides.filter((s) => s !== e.side)] : e.sides;
        // Ein Preisschild darf im zweiten Anlauf auch Häfen verdecken, die gerade nichts zu bieten haben.
        for (const [s, strict] of m.note ? [...sides.map((s) => [s, true] as const), ...sides.map((s) => [s, false] as const)] : sides.map((s) => [s, true] as const)) {
          const x0 = s === 'r' ? e.sx + r + 4 : s === 'l' ? e.sx - r - 4 - w : e.sx - w / 2;
          const y0 = s === 'o' ? e.sy - r - 2 - h : s === 'u' ? e.sy + r + 2 : e.sy - LINE / 2;
          const b: [number, number, number, number] = [x0, y0, x0 + w, y0 + h];
          const own = dots.some(({ box: d, e: o }) => o !== e && (strict || !!o.mark.note) && d[0] < b[2] && d[2] > b[0] && d[1] < b[3] && d[3] > b[1]);
          if (taken.some((t) => t[0] < b[2] + 3 && t[2] > b[0] - 3 && t[1] < b[3] + 1 && t[3] > b[1] - 1) || (own && !must)) continue;
          if (b[0] < edge[0] || b[1] < edge[1] || b[2] > edge[2] || b[3] > edge[3]) continue;
          side = s;
          box = b;
          break;
        }
        if (!side && must) {
          side = e.sides[0];
          box = [e.sx + r, e.sy - 8, e.sx + r + w, e.sy + 8];
        }
      }
      if (box) taken.push(box);
      e.side = side;
      e.box = box;
      const cls = `hafen ${side ? `an ${side}` : 'aus'} ${m.open ? 'offen' : 'zu'}${m.office ? ' kontor' : ''}${m.shut ? ` ${m.shut}` : ''}${m.index === this.selected ? ' wahl' : ''}${m.index === this.hovered ? ' zeig' : ''}${m.tone ? ` ${m.tone}` : ''}`;
      if (e.el.className !== cls) e.el.className = cls;
      e.el.style.display = '';
      e.el.style.transform = `translate(${e.sx.toFixed(1)}px,${e.sy.toFixed(1)}px)`;
      e.el.style.setProperty('--r', `${r.toFixed(1)}px`);
    }
  }

  private radius(e: Entry, close: number): number {
    const m = e.mark;
    const base = 1.7 + Math.sqrt(Math.max(0.3, m.size)) * 1.25;
    return base * (0.72 + close * 0.62) * (m.open ? 1 : 0.72) + (m.index === this.selected || m.index === this.hovered || m.note ? 1 : 0);
  }

  /** Hafen unter dem Zeiger, sonst −1. */
  hit(sx: number, sy: number, reach = 13): number {
    let best = -1;
    let dist = reach;
    for (const e of this.list) {
      if (!e?.seen) continue;
      const d = Math.hypot(e.sx - sx, e.sy - sy);
      if (d < dist) {
        dist = d;
        best = e.mark.index;
      }
    }
    if (best >= 0) return best;
    for (const e of this.list) {
      const b = e?.box;
      if (b && sx >= b[0] - 2 && sx <= b[2] + 2 && sy >= b[1] && sy <= b[3]) return e.mark.index;
    }
    return -1;
  }

  at(index: number): { x: number; y: number; seen: boolean } | null {
    const e = this.list[index];
    return e ? { x: e.sx, y: e.sy, seen: e.seen } : null;
  }
}
