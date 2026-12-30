import type { Curve } from '../util.ts';

/** Preisniveau gegenüber 1955 für Heuern, Hafengeld, Kanalgebühren und alles, was an Land bezahlt wird. */
export const WAGES: Curve = [1955, 1, 1965, 1.15, 1973, 1.55, 1980, 2.2, 1990, 2.6, 2000, 2.6, 2010, 3.2, 2020, 3.5, 2035, 4.4, 2050, 5];

/** Preisniveau der Werften gegenüber 1955. */
export const BUILD: Curve = [1955, 1, 1965, 1, 1973, 1.4, 1980, 1.75, 1990, 1.9, 2000, 1.7, 2008, 2.2, 2020, 2.1, 2035, 2.6, 2050, 3];
