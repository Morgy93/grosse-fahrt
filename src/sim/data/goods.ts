import type { Curve } from '../util.ts';

/** Ladungsarten. Sie entscheiden, welches Schiff etwas tragen kann. */
export type CargoClass = 'S' | 'K' | 'B' | 'T' | 'G' | 'A';

export const CARGO_CLASS_NAME: Record<CargoClass, string> = {
  S: 'Stückgut',
  K: 'Kühlgut',
  B: 'Schüttgut',
  T: 'Tankladung',
  G: 'Flüssiggas',
  A: 'Fahrzeuge',
};

export type GoodId =
  | 'kaffee' | 'kakao' | 'tee' | 'baumwolle' | 'textil' | 'maschinen' | 'elektronik' | 'papier' | 'wein' | 'stahl'
  | 'fruechte' | 'fleisch' | 'fisch'
  | 'kohle' | 'erz' | 'getreide' | 'holz' | 'duenger' | 'zucker'
  | 'rohoel' | 'kraftstoff' | 'chemie' | 'gas' | 'autos' | 'wind' | 'ammoniak' | 'sammel'
  | 'tabak' | 'reis' | 'kautschuk' | 'oelsaat' | 'kupfer' | 'bauxit' | 'aluminium' | 'bleizink';

export interface Good {
  id: GoodId;
  name: string;
  /** Andere Bezeichnung ab einem bestimmten Jahr, aufsteigend sortiert. */
  names?: readonly (readonly [number, string])[];
  cls: CargoClass;
  /** Zusätzliche Ladungsart, solange es noch keine Spezialschiffe gibt. */
  alt?: CargoClass;
  /** Weltmarktpreis je Tonne. */
  price: Curve;
  /** Welthandelsmenge relativ zu den übrigen Waren. */
  volume: Curve;
  /** Preisabschlag beim Erzeuger. Der Aufschlag beim Verbraucher ergibt sich aus dem Weg. */
  spread: number;
  /** Laderaum je Tonne, Sperriges über 1. Nie darunter: Schweres lässt zwar Raum frei, aber mehr als ihre Tragfähigkeit trägt kein Schiff. */
  stow: number;
  /** Tage, nach denen die Ware an Wert verliert. */
  fresh?: number;
  /** Übliche Schwankung des Preises je Hafen. */
  noise: number;
}

/** Spielstände merken sich die Nummer einer Ware. Neue kommen deshalb immer ans Ende. */
export const GOODS: readonly Good[] = [
  { id: 'kaffee', name: 'Kaffee', cls: 'S', price: [1955, 1200, 1965, 900, 1977, 2600, 1981, 1600, 1986, 2100, 1993, 900, 1997, 1900, 2002, 700, 2011, 2300, 2019, 1300, 2025, 2900, 2040, 2200], volume: [1955, 1, 2000, 1.6, 2035, 2], spread: 0.07, stow: 1.1, noise: 0.05 },
  { id: 'kakao', name: 'Kakao', cls: 'S', price: [1955, 700, 1977, 2500, 1985, 1500, 2000, 700, 2011, 1900, 2022, 1700, 2024, 4800, 2028, 3000, 2040, 2400], volume: [1955, 0.6, 2035, 1.3], spread: 0.08, stow: 1.1, noise: 0.06 },
  { id: 'tee', name: 'Tee und Gewürze', cls: 'S', price: [1955, 1300, 1985, 1500, 2000, 1200, 2035, 1800], volume: 0.5, spread: 0.07, stow: 1.3, noise: 0.05 },
  { id: 'baumwolle', name: 'Baumwolle und Wolle', cls: 'S', price: [1955, 750, 1973, 1300, 1986, 900, 1995, 1500, 2001, 800, 2011, 2400, 2020, 1200, 2040, 1400], volume: [1955, 1, 2000, 0.8], spread: 0.07, stow: 1.5, noise: 0.05 },
  { id: 'textil', name: 'Textilien', cls: 'S', price: [1955, 2300, 1980, 2200, 2000, 1700, 2035, 1500], volume: [1955, 0.6, 1980, 1.4, 2005, 3, 2035, 3.2], spread: 0.07, stow: 1.5, noise: 0.04 },
  { id: 'maschinen', name: 'Maschinen', cls: 'S', price: [1955, 1700, 2035, 2500], volume: [1955, 1.6, 1980, 2, 2010, 2.8], spread: 0.05, stow: 1.2, noise: 0.03 },
  { id: 'elektronik', name: 'Elektronik', names: [[1955, 'Radios und Nähmaschinen'], [1972, 'Fernseher und Radios'], [1993, 'Elektronik']], cls: 'S', price: [1955, 3600, 1975, 5500, 1995, 8000, 2035, 9000], volume: [1955, 0.2, 1970, 0.8, 1990, 2.2, 2010, 4, 2035, 4.5], spread: 0.05, stow: 1.7, noise: 0.03 },
  { id: 'papier', name: 'Papier und Zellstoff', cls: 'S', price: [1955, 160, 1990, 300, 2035, 280], volume: [1955, 1.4, 1995, 1.8, 2035, 1.2], spread: 0.12, stow: 1.2, noise: 0.05 },
  { id: 'wein', name: 'Wein und Spirituosen', cls: 'S', price: [1955, 800, 2035, 1400], volume: [1955, 0.5, 2000, 0.9], spread: 0.07, stow: 1.3, noise: 0.05 },
  { id: 'stahl', name: 'Stahl', cls: 'S', alt: 'B', price: [1955, 120, 1974, 260, 1981, 230, 1999, 170, 2008, 520, 2016, 260, 2021, 540, 2040, 420], volume: [1955, 1.6, 1980, 2, 2005, 2.4], spread: 0.13, stow: 1, noise: 0.06 },

  { id: 'fruechte', name: 'Obst und Südfrüchte', cls: 'K', price: [1955, 150, 2035, 280], volume: [1955, 1.3, 2000, 2], spread: 0.22, stow: 1.8, fresh: 20, noise: 0.08 },
  { id: 'fleisch', name: 'Gefrierfleisch', cls: 'K', price: [1955, 520, 1975, 900, 2035, 1500], volume: [1955, 0.9, 2010, 1.7], spread: 0.1, stow: 1.5, fresh: 60, noise: 0.05 },
  { id: 'fisch', name: 'Fisch', cls: 'K', price: [1955, 260, 2035, 1100], volume: [1955, 0.8, 2010, 1.2], spread: 0.14, stow: 1.5, fresh: 25, noise: 0.08 },

  { id: 'kohle', name: 'Kohle', cls: 'B', price: [1955, 14, 1973, 18, 1980, 45, 1999, 26, 2008, 125, 2016, 60, 2022, 200, 2026, 90, 2040, 45], volume: [1955, 2.4, 1965, 1.8, 1985, 2.6, 2010, 3.6, 2030, 2.2, 2040, 1.4], spread: 0.22, stow: 1.1, noise: 0.08 },
  { id: 'erz', name: 'Erz', cls: 'B', price: [1955, 12, 1980, 22, 2002, 22, 2008, 105, 2011, 125, 2016, 50, 2021, 115, 2040, 80], volume: [1955, 1.8, 1973, 3.2, 1990, 3, 2010, 5.5, 2035, 5], spread: 0.25, stow: 1, noise: 0.06 },
  { id: 'getreide', name: 'Getreide', cls: 'B', price: [1955, 70, 1972, 75, 1974, 180, 1987, 110, 1996, 190, 2000, 110, 2008, 280, 2016, 170, 2022, 340, 2027, 210], volume: [1955, 2, 1980, 2.8, 2020, 3.8], spread: 0.16, stow: 1.25, noise: 0.07 },
  { id: 'holz', name: 'Holz', cls: 'B', alt: 'S', price: [1955, 45, 1980, 90, 2035, 170], volume: [1955, 1.8, 2000, 1.6], spread: 0.2, stow: 1.5, noise: 0.06 },
  { id: 'duenger', name: 'Dünger und Salz', cls: 'B', price: [1955, 35, 1974, 95, 1990, 90, 2008, 380, 2010, 200, 2022, 460, 2027, 250], volume: [1955, 1.2, 2000, 1.8], spread: 0.22, stow: 1, noise: 0.07 },
  { id: 'zucker', name: 'Zucker', cls: 'B', alt: 'S', price: [1955, 90, 1972, 110, 1974, 520, 1977, 180, 1980, 480, 1985, 110, 2000, 170, 2011, 470, 2020, 280], volume: [1955, 1, 2000, 1.2], spread: 0.16, stow: 1.15, noise: 0.09 },

  { id: 'rohoel', name: 'Rohöl', cls: 'T', price: [1955, 15, 1973, 20, 1974, 75, 1979, 110, 1981, 225, 1986, 95, 1998, 80, 2008, 600, 2009, 370, 2012, 690, 2016, 280, 2020, 250, 2022, 600, 2027, 450, 2040, 280], volume: [1955, 2.6, 1973, 7, 1985, 4.6, 2005, 7, 2020, 6.8, 2035, 4.5], spread: 0.2, stow: 1, noise: 0.06 },
  { id: 'kraftstoff', name: 'Kraftstoffe', cls: 'T', price: [1955, 26, 1973, 34, 1974, 110, 1981, 300, 1986, 140, 1998, 120, 2008, 800, 2009, 500, 2012, 900, 2016, 400, 2020, 360, 2022, 900, 2027, 620, 2040, 420], volume: [1955, 1.8, 1985, 2.4, 2015, 3.4, 2035, 2.4], spread: 0.16, stow: 1.1, noise: 0.06 },
  { id: 'chemie', name: 'Chemikalien', cls: 'T', price: [1955, 150, 1980, 420, 2008, 900, 2035, 760], volume: [1955, 0.6, 1980, 1.4, 2010, 2.2], spread: 0.1, stow: 1.1, noise: 0.05 },
  { id: 'gas', name: 'Flüssiggas', cls: 'G', price: [1965, 55, 1980, 180, 2000, 140, 2008, 420, 2016, 260, 2022, 1300, 2027, 480, 2040, 360], volume: [1964, 0, 1972, 0.8, 1990, 1.4, 2010, 2.4, 2025, 3.6, 2035, 3.4], spread: 0.16, stow: 1, noise: 0.07 },
  { id: 'autos', name: 'Autos', cls: 'A', alt: 'S', price: [1955, 1400, 1980, 2700, 2005, 6000, 2035, 9500], volume: [1955, 0.8, 1970, 1.5, 1985, 2.4, 2010, 3], spread: 0.05, stow: 3.4, noise: 0.03 },

  { id: 'wind', name: 'Windkraftanlagen', cls: 'S', price: [1998, 3600, 2035, 4200], volume: [1997, 0, 2006, 0.8, 2020, 1.6, 2035, 2.6], spread: 0.05, stow: 2.6, noise: 0.03 },
  { id: 'ammoniak', name: 'Grüner Ammoniak', cls: 'T', price: [2026, 700, 2035, 520], volume: [2026, 0, 2030, 1.2, 2040, 3.4], spread: 0.14, stow: 1.1, noise: 0.05 },
  // Gemischte Ladung der Liniendienste, wird nicht einzeln gehandelt.
  { id: 'sammel', name: 'Sammelgut', cls: 'S', price: 1500, volume: 0, spread: 0, stow: 1.3, noise: 0 },

  { id: 'tabak', name: 'Tabak', cls: 'S', price: [1955, 1250, 1970, 1150, 1980, 2300, 1990, 3400, 2000, 3000, 2015, 4900, 2040, 5000], volume: [1955, 0.6, 1995, 0.8, 2035, 0.4], spread: 0.07, stow: 1.6, noise: 0.04 },
  { id: 'reis', name: 'Reis', cls: 'S', alt: 'B', price: [1955, 140, 1972, 145, 1974, 540, 1976, 255, 1981, 480, 1986, 210, 1996, 330, 2001, 175, 2008, 650, 2015, 385, 2024, 590, 2026, 400, 2040, 430], volume: [1955, 1, 1990, 1.2, 2020, 2], spread: 0.13, stow: 1.2, noise: 0.06 },
  { id: 'kautschuk', name: 'Kautschuk', cls: 'S', price: [1955, 820, 1960, 780, 1970, 410, 1974, 750, 1980, 1430, 1986, 810, 1995, 1580, 2001, 580, 2008, 2600, 2011, 4800, 2016, 1600, 2024, 2400, 2040, 2200], volume: [1955, 1, 1995, 1.2, 2020, 1.7], spread: 0.08, stow: 1.4, noise: 0.05 },
  { id: 'oelsaat', name: 'Ölsaaten', cls: 'B', alt: 'S', price: [1955, 130, 1965, 117, 1971, 125, 1973, 290, 1977, 280, 1985, 225, 1988, 300, 2001, 196, 2008, 520, 2012, 590, 2019, 370, 2022, 675, 2026, 430, 2040, 450], volume: [1955, 0.8, 1975, 1.5, 2000, 2.4, 2020, 3.8], spread: 0.15, stow: 1.3, noise: 0.07 },
  { id: 'kupfer', name: 'Kupfer', cls: 'S', alt: 'B', price: [1955, 970, 1958, 550, 1966, 1500, 1972, 1070, 1974, 2050, 1977, 1300, 1980, 2180, 1986, 1370, 1989, 2850, 1993, 1900, 1995, 2930, 2002, 1560, 2006, 6700, 2009, 5100, 2011, 8800, 2016, 4900, 2021, 9300, 2040, 10500], volume: [1955, 0.8, 1990, 1.2, 2015, 2], spread: 0.06, stow: 1, noise: 0.05 },
  { id: 'bauxit', name: 'Bauxit und Tonerde', cls: 'B', price: [1955, 18, 1970, 22, 1975, 45, 1981, 70, 1990, 75, 2000, 60, 2008, 95, 2016, 85, 2024, 140, 2040, 110], volume: [1955, 0.8, 1973, 1.6, 2000, 2, 2012, 2.6, 2025, 4], spread: 0.22, stow: 1, noise: 0.06 },
  { id: 'aluminium', name: 'Aluminium', cls: 'S', alt: 'B', price: [1955, 520, 1970, 560, 1974, 760, 1980, 1780, 1982, 990, 1988, 2550, 1993, 1140, 1995, 1800, 2002, 1350, 2007, 2640, 2009, 1670, 2011, 2400, 2016, 1600, 2022, 2700, 2040, 2600], volume: [1955, 0.5, 1975, 1, 2000, 1.8, 2035, 2.4], spread: 0.07, stow: 1, noise: 0.05 },
  { id: 'bleizink', name: 'Blei und Zink', cls: 'S', alt: 'B', price: [1955, 280, 1970, 300, 1974, 910, 1977, 600, 1979, 970, 1985, 590, 1989, 1170, 1993, 680, 1997, 970, 2002, 620, 2007, 2900, 2009, 1690, 2014, 2130, 2018, 2580, 2022, 2800, 2040, 2400], volume: [1955, 0.8, 2000, 1], spread: 0.09, stow: 1, noise: 0.05 },
];

export const GOOD_INDEX: Record<GoodId, number> = Object.fromEntries(GOODS.map((g, i) => [g.id, i])) as Record<GoodId, number>;

export function goodName(g: Good, year: number): string {
  let name = g.name;
  if (g.names) for (const [from, n] of g.names) if (year >= from) name = n;
  return name;
}
