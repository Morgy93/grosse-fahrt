/**
 * Seewege als Netz aus Wegpunkten. Jede Kette in `CHAINS` verbindet die
 * genannten Punkte der Reihe nach, Häfen heißen dabei wie in `ports.ts`.
 * `node tools/check-lanes.ts` prüft, dass keine Strecke über Land führt.
 */
export const WAYPOINTS: Record<string, readonly [lat: number, lon: number]> = {
  // Nordsee
  elbe: [54.0, 8.25], elbeIn: [53.88, 8.9], weser: [53.85, 8.05], ems: [53.62, 6.45], helgo: [54.05, 7.5], tersch: [53.65, 4.7], texel: [52.8, 3.9],
  maas: [52.0, 3.75], schelde: [51.47, 3.3], thames: [51.55, 1.5], dover: [51.0, 1.45], tyne: [55.02, -1.1],
  doggerS: [54.3, 3.2], fisher: [56.6, 6.6], nordN: [58.0, 1.8], skagW: [57.7, 8.4], skagen: [57.92, 10.7], oslof: [59.0, 10.62], oslofIn: [59.45, 10.58],
  gbg: [57.62, 11.5], lindes: [57.7, 6.7], karmoy: [59.2, 4.7], bergenA: [60.45, 4.6],
  // Ostsee
  kattegat: [56.9, 11.95], kullen: [56.25, 12.3], helsingoer: [56.04, 12.66], kbh: [55.72, 12.72], drogden: [55.28, 12.72],
  beltN: [56.05, 11.05], beltM: [55.35, 11.0], beltS: [54.8, 10.88], kielB: [54.55, 10.55], kielH: [54.47, 10.25], brunsb: [53.89, 9.14],
  fehmarn: [54.6, 11.2], luebB: [54.1, 11.05], kadet: [54.45, 12.2], arkona: [54.85, 13.6], bornholm: [55.24, 14.35], suedOst: [55.3, 16.8],
  danzB: [54.7, 19.15], gotlandS: [56.3, 18.6], gotlandO: [57.6, 19.9], sandhamn: [59.2, 19.35], finnW: [59.35, 22.4], finnM: [59.85, 24.95], finnO: [60.0, 27.2], kronst: [59.94, 28.75],
  // Nordatlantik und britische Inseln
  pentE: [58.66, -2.3], pentW: [58.8, -4.4], hebrid: [58.9, -7.4], stkilda: [56.6, -8.6], malin: [55.6, -7.3], nordkanal: [55.27, -5.93], galloway: [54.55, -5.2], man: [53.95, -5.0],
  anglesey: [53.55, -4.7], mersey: [53.5, -3.45], irisch: [52.8, -5.6], tuskar: [51.8, -6.0], landsend: [50.0, -6.3], fastnet: [51.1, -10.0],
  kanalO: [50.4, -0.3], kanalM: [49.95, -2.3], kanalW: [49.3, -4.6], ushant: [48.75, -5.9], seine: [49.55, -0.2],
  island1: [61.6, -13.0], island2: [63.2, -19.5], island3: [63.55, -23.3], faxa: [64.2, -22.6],
  biskaya: [45.6, -5.0], abra: [43.6, -3.12], finist: [43.2, -9.75], tejo: [38.62, -9.6], stvincent: [36.8, -9.3], cadiz: [36.1, -7.0],
  casaA: [33.75, -7.9], kanaren: [29.6, -14.9], palmasA: [28.25, -15.2], canS: [27.0, -14.6], blanc: [20.8, -18.0], dakarA: [14.6, -17.8],
  // Mittelmeer
  gibW: [35.93, -5.8], gibO: [36.05, -5.0], alboran: [36.25, -2.8], palos: [37.45, -0.2], ibiza: [38.75, 0.72], barcA: [41.25, 2.3], creus: [42.4, 4.0], lion: [43.1, 5.2],
  hyeres: [42.85, 6.6], genA: [44.2, 8.85], korsN: [43.2, 9.5], elba: [42.45, 9.9], tyrrh: [40.4, 11.6], trapani: [38.25, 11.9], tunis: [37.62, 9.7], capbon: [37.35, 11.4],
  algA: [37.0, 3.1], sizS: [36.45, 13.6], malta: [36.35, 15.0], ionisch: [36.0, 19.0], strom: [38.87, 15.33], messina: [38.2, 15.62], messS: [37.6, 15.6],
  matapan: [36.05, 22.4], maleas: [36.0, 23.15], myrto: [36.9, 23.6], piraeusA: [37.75, 23.6], sunion: [37.5, 24.0], kafireas: [38.03, 24.62], lemnos: [39.5, 25.5],
  dardW: [40.02, 26.1], dardM: [40.2, 26.41], dardO: [40.42, 26.73], marmara: [40.75, 28.1], bosN: [41.27, 29.17], schwarz: [43.6, 30.3], odessaA: [46.3, 31.0],
  kretaS: [34.5, 24.0], alexA: [31.4, 29.7], portsaid: [31.45, 32.4],
  // Rotes Meer und Arabien
  suez: [29.75, 32.53], jubal: [27.7, 33.95], rotN: [25.5, 35.6], rotM: [20.5, 38.4], rotS: [15.0, 41.8], bab: [12.55, 43.35], aden: [12.2, 45.5], golfAden: [13.1, 51.5], sokotra: [13.6, 55.0],
  hadd: [22.4, 60.4], oman: [25.0, 57.6], hormuz: [26.52, 56.5], golfS: [25.95, 55.0], dubaiA: [25.4, 55.1], golfM: [26.75, 51.9], dohaA: [25.6, 52.0], kuwaitA: [28.9, 48.9],
  // Indischer Ozean
  gujarat: [19.0, 70.0], bombayA: [18.85, 72.5], malabar: [11.0, 74.4], achtgrad: [7.6, 72.9], comorin: [7.4, 77.3], colomboA: [6.85, 79.5], dondra: [5.7, 80.6], lankaO: [7.0, 82.4],
  bengalen: [16.0, 89.0], chittA: [21.6, 91.5], nikobar: [6.2, 94.6], somaliaN: [12.35, 51.6], somaliaO: [5.0, 50.8], kenia: [-3.5, 42.0], mombasaA: [-4.15, 39.95],
  mosN: [-10.5, 41.6], mosM: [-17.0, 41.4], mosS: [-25.5, 36.5], durbanA: [-30.0, 31.5], madagN: [-10.8, 50.6], madagO: [-17.0, 51.8], madagS: [-27.0, 47.0], agulhas: [-35.6, 21.0], kap: [-34.6, 17.9], kapA: [-33.8, 18.1],
  // Südostasien
  malN: [5.6, 97.9], malM: [3.1, 100.5], malS: [1.75, 102.6], singW: [1.17, 103.45], singO: [1.28, 104.35], scsS: [4.4, 105.2], scsM: [8.6, 109.2], siamM: [8.6, 103.4], siamN: [12.4, 100.6], mekong: [10.0, 107.3],
  scsN: [15.0, 113.4], hkA: [22.0, 114.3], manilaA: [14.25, 120.3], luzonW: [18.6, 119.9], bashi: [21.0, 121.4], taiwanS: [23.0, 118.6], taiwanN: [25.4, 120.7], taiwanO: [23.6, 122.6],
  karim: [-1.8, 108.4], javaA: [-5.5, 107.0], sunda: [-6.0, 105.55], sundaW: [-6.9, 104.4], java1: [-5.6, 112.0], lombokN: [-7.75, 116.0], lombok: [-8.75, 115.72], lombokS: [-10.0, 115.4],
  makS: [-4.6, 117.9], makN: [0.8, 119.2], celebes: [3.6, 122.5], mindanao: [5.0, 125.9], philO: [9.0, 127.5],
  // Ostasien
  ecsS: [28.2, 122.6], shA: [31.1, 122.7], cheju: [32.5, 126.4], koreaS: [34.0, 128.2], busanA: [34.85, 129.12], osumi: [30.88, 130.75], shikoku: [32.4, 134.0], izu: [34.3, 138.8], tokio: [34.85, 139.72], boso: [34.6, 140.6],
  // Pazifik
  aleutS: [50.4, -170.0], juan: [48.5, -125.2], juanIn: [48.28, -123.3], georgia: [48.95, -123.3], mendoc: [40.3, -125.3], concep: [34.3, -121.2], laA: [33.5, -118.35],
  baja: [27.5, -115.6], lucas: [22.4, -110.4], corrientes: [17.6, -104.0], tehuan: [13.6, -95.5], nicoya: [8.2, -85.7], azuero: [6.95, -80.4], panaS: [8.6, -79.45],
  guayA: [-3.2, -80.95], parinas: [-4.7, -81.8], callaoA: [-12.1, -77.5], nazca: [-16.8, -76.6], valpA: [-33.0, -72.0], chiloe: [-45.0, -76.5], magW: [-52.6, -75.1], hornW: [-56.2, -71.0], horn: [-56.5, -67.0], hornO: [-55.3, -63.0],
  salomon: [-11.6, 164.0], koralle: [-24.0, 155.4], coralN: [-13.0, 147.5], torresO: [-9.75, 144.3], torresW: [-10.55, 141.4], arafura: [-10.2, 135.5], timor: [-10.6, 127.5], philS: [2.0, 158.0], tasmanN: [-34.0, 172.6], aucklA: [-36.3, 175.0], sydA: [-33.9, 151.6],
  hedA: [-19.6, 118.3], nwCape: [-21.5, 113.4], leeuwin: [-34.8, 114.5], bightS: [-39.2, 142.5], bass: [-39.4, 146.8], howe: [-37.9, 150.4], mikroN: [18.0, 146.0],
  // Atlantik West
  race: [46.2, -52.9], cabot: [47.3, -59.8], gaspe: [49.45, -65.4], lorenz1: [49.2, -67.0], lorenz2: [48.2, -69.4], quebec: [47.03, -70.86], coudres: [47.09, -70.7], malbaie: [47.52, -70.17], sable: [43.2, -60.5], nantuck: [40.4, -69.4], nyA: [40.42, -73.75],
  hatteras: [35.0, -75.0], norfA: [36.95, -75.8], floridaO: [28.5, -79.9], floridaS: [25.2, -79.75], keys: [24.2, -81.6], tortugas: [24.35, -83.4], missA: [28.8, -89.35], galvest: [29.15, -94.5], veraA: [19.4, -95.8], yucatan: [21.7, -85.6],
  havA: [23.3, -82.4], bahamaN: [28.0, -77.4], caicos: [22.4, -72.4], windward: [19.95, -73.95], jamaika: [17.8, -75.3], colon: [9.55, -79.9], cartA: [10.6, -75.9], guajira: [12.85, -71.2], maraA: [11.4, -71.05], tobago: [11.7, -60.2],
  // Atlantik Süd
  saoroque: [-4.6, -34.9], recife: [-8.0, -34.2], abrolhos: [-18.2, -37.6], vitoA: [-20.4, -39.9], cabofrio: [-23.4, -41.6], santosA: [-24.3, -46.1], riogr: [-33.0, -50.8], plata: [-35.7, -55.0], plataIn: [-35.1, -57.0], patag: [-47.0, -63.0], magO: [-52.4, -68.4], magM: [-53.3, -70.7], magM2: [-53.97, -71.2], magM3: [-53.52, -72.54],
  verde: [14.9, -21.0], palmasC: [4.0, -7.9], abidA: [5.05, -4.0], guineaW: [8.5, -15.8], lagosA: [6.15, 3.35], guineaS: [0.5, 3.0], azoren: [36.2, -31.0],
  // Nordostpassage
  nordkap: [71.6, 26.0], barents: [74.5, 45.0], sewer: [77.3, 68.0], tscheljuskin: [77.95, 104.0], laptew: [76.9, 135.0], ostsib: [72.8, 162.0], long: [70.3, 177.5], bering: [65.7, -168.55], beringS: [58.5, -174.5], kamtsch: [50.5, 160.5],
  // Um Kaps, Inseln und Flussbiegungen herum
  schulau: [53.57, 9.67], stade: [53.63, 9.55], glueckst: [53.77, 9.4], stoer: [53.83, 9.34], brokdorf: [53.87, 9.26], knock: [53.33, 7.04], eemshaven: [53.38, 6.97], emsM: [53.48, 6.86],
  bath: [51.38, 4.21], hansweert: [51.41, 3.99], terneuzen: [51.37, 3.8], vlissing: [51.43, 3.5], tilbury: [51.47, 0.45], mucking: [51.48, 0.48], southend: [51.5, 0.56],
  hvitsten: [59.59, 10.64], droebak: [59.69, 10.58], oscarsborg: [59.73, 10.54], nesodden: [59.81, 10.555], hjelte: [60.45, 5.02], askoy: [60.41, 5.11], moen: [54.9, 12.6], hammeren: [55.4, 14.85], vaxholmO: [59.45, 18.45], vaxholm: [59.385, 18.3], kotlin: [60.04, 29.32],
  engey: [64.175, -21.95], faro: [38.275, 15.64], dardS: [40.05, 26.28], canakkale: [40.16, 26.39], dardN: [40.31, 26.59], marmaraW: [40.72, 27.63], yesil: [40.94, 28.92], haydar: [41.03, 29.0], bebek: [41.06, 29.05], bospor: [41.12, 29.08], sariyer: [41.17, 29.08], naxosO: [37.13, 25.89], amorgos: [36.88, 26.11], kythnos: [37.27, 24.43],
  hafun: [10.45, 51.85], kuwaitB: [29.43, 48.0], bombayB: [18.88, 72.84], sombrero: [6.7, 92.95], lamma: [22.27, 114.09], canGio: [10.45, 106.99], locTau: [10.52, 106.94], canGioN: [10.53, 106.91], nhaBe: [10.54, 106.875],
  uraga: [35.23, 139.78], honmoku: [35.4, 139.72], erabu: [30.65, 130.1], gotoW: [32.4, 128.35], koshiki: [31.35, 129.5], ryukyuS: [25.2, 128.6], fuca: [48.28, -124.0], boundary: [48.73, -123.17], saturna: [48.84, -123.25], burrard: [49.3, -123.28], lionsgate: [49.31, -123.14],
  morro: [-2.64, -80.1], puna: [-2.57, -79.89], guayas: [-2.45, -79.84], guayasN: [-2.31, -79.86], heads: [-33.84, 151.29], rote: [-11.3, 122.9], sumbaS: [-10.75, 120.4], rangitoto: [-36.83, 174.83],
  varennes: [45.73, -73.45], contrecoeur: [45.91, -73.23], lanoraie: [45.96, -73.22], sorel: [46.04, -73.17], stpierre: [46.11, -73.01], yamachiche: [46.17, -72.95], nicolet: [46.29, -72.62], troisriv: [46.36, -72.5], gentilly: [46.46, -72.26], batiscan: [46.54, -72.17],
  deschamb: [46.62, -71.95], portneuf: [46.665, -71.87], neuville: [46.66, -71.67], carouge: [46.745, -71.33], levis: [46.77, -71.28], orleans: [46.98, -70.98],
  narrows: [40.57, -74.04], jersey: [39.0, -74.1], hampton: [36.98, -76.3], galvestI: [29.36, -94.78], sancarlos: [10.92, -71.56], toas: [10.81, -71.62], zulia: [10.72, -71.56], kapverden: [15.65, -23.4],
  magN0: [-52.45, -69.47], magF: [-53.82, -70.97], magI: [-53.7, -72.13], magL: [-53.19, -73.31],
  faeroer: [61.15, -7.0], samoa: [-14.3, -173.2], cayman: [19.95, -79.6],
  humber: [54.1, 0.6],
  norfolkO: [52.9, 2.3],
  buchan: [57.5, -1.3],
  storeN: [55.72, 10.82],
  fehmarnO: [54.42, 11.42],
  bornS: [54.85, 15.0],
  shetN: [61.2, -0.8],
  ortegal: [44.1, -7.9],
  dreispitz: [4.4, -2.1],
  sardW: [39.5, 7.6],
  menorcaO: [40.2, 5.0],
  kretaW: [35.3, 23.2],
  nil: [31.8, 31.0],
  aegO1: [38.2, 25.5],
  aegO2: [37.25, 25.65],
  aegO3: [36.55, 26.15],
  kasos: [35.55, 26.55],
  suezGolf: [28.82, 32.95],
  salalah: [16.4, 55.2],
  masirah: [20.0, 59.5],
  galle: [5.85, 79.85],
  hamban: [5.8, 81.5],
  eastlon: [-33.4, 28.6],
  stfranz: [-34.8, 25.3],
  camau: [8.0, 104.9],
  conson: [8.2, 106.6],
  bintanO: [1.2, 105.1],
  belitung: [-3.1, 108.8],
  bolinao: [16.3, 119.4],
  haro: [48.6, -123.2],
  sbarb: [34.25, -119.95],
  sbarb2: [33.88, -119.0],
  coiba: [6.6, -82.3],
  mala: [7.3, -79.65],
  manta: [-1.0, -81.4],
  elena: [-2.4, -81.5],
  aguja: [-6.0, -81.8],
  chimbote: [-9.2, -79.4],
  arauco: [-37.3, -74.3],
  penas: [-49.5, -77.0],
  byron: [-28.6, 154.4],
  macquarie: [-32.4, 153.4],
  palauN: [9.6, 134.5],
  neukalW: [-20.5, 161.3],
  nzNord: [-34.15, 173.3],
  whang: [-35.3, 175.0],
  ostkap: [-37.4, 179.3],
  barrow: [-20.2, 115.0],
  sharkbay: [-25.5, 112.3],
  rottnest: [-32.0, 114.9],
  catal: [32.45, -118.0],
  hawaiiN: [23.2, -157.5],
  hawaiiS: [18.2, -156.2],
  honguedo: [49.2, -64.0],
  pierre: [46.4, -57.0],
  scatarie: [46.1, -59.2],
  progreso: [22.6, -89.5],
  inagua: [20.75, -72.85],
  bahamaO: [25.0, -73.4],
  cardenas: [23.5, -80.5],
  altbahama: [22.35, -77.6],
  holguin: [21.4, -75.4],
  venezG: [12.2, -70.75],
  monaN: [19.1, -67.9],
  monaS: [17.6, -67.9],
  kanW: [29.6, -20.8],
  antillen: [18.9, -60.4],
  stad: [62.3, 4.3],
  lofoten: [67.8, 10.8],
  tromso: [70.7, 17.4],
  norton: [63.0, -167.4],
  wilkiW: [77.4, 97.0],
  wilkiO: [77.6, 111.0],
  neusib: [77.0, 143.0],
  neusibO: [75.4, 153.0],
  tschuk: [68.4, -175.3],
  magN1: [-52.55, -69.7],
  magN2: [-52.78, -70.45],
  magM4: [-52.97, -73.74],
  magWA: [-53.2, -76.6],
  stewart: [-48.6, 166.0],
  pazS: [-55.5, -140.0],
  azorenN: [41.2, -32.0],
  maisi: [20.5, -73.8],
};

/** Ketten verbundener Punkte. */
export const CHAINS: readonly string[] = [
  // Deutsche Bucht und Nordsee
  'hamburg schulau stade glueckst stoer brokdorf brunsb elbeIn elbe helgo tersch texel maas dover', 'bremerhaven weser helgo', 'emden knock eemshaven emsM ems tersch', 'ems helgo', 'weser elbe',
  'rotterdam maas', 'antwerpen bath hansweert terneuzen vlissing schelde maas', 'schelde dover', 'london tilbury mucking southend thames dover', 'thames maas', 'thames texel', 'newcastle tyne doggerS tersch', 'tyne humber norfolkO thames', 'norfolkO maas', 'humber tersch', 'tyne buchan pentE', 'tyne nordN', 'tyne fisher', 'doggerS helgo', 'doggerS maas',
  'helgo fisher skagW skagen', 'elbe fisher', 'fisher lindes', 'tersch fisher', 'lindes skagW', 'lindes karmoy bergenA hjelte askoy bergen', 'lindes nordN pentE', 'karmoy pentE', 'fisher karmoy', 'fisher nordN',
  'skagen oslof oslofIn hvitsten droebak oscarsborg nesodden oslo', 'skagen gbg goeteborg', 'oslof gbg', 'gbg kattegat', 'skagen kattegat', 'skagW oslof',
  // Ostsee
  'kattegat kullen helsingoer kbh drogden arkona', 'kbh kopenhagen', 'kattegat beltN storeN beltM beltS fehmarn', 'beltS kielB kielH', 'kielB fehmarn', 'fehmarn fehmarnO luebB luebeck', 'fehmarnO kadet', 'fehmarn kadet arkona', 'drogden moen kadet', 'drogden bornholm',
  'arkona bornholm hammeren suedOst danzB danzig', 'arkona bornS suedOst', 'suedOst gotlandS gotlandO sandhamn vaxholmO vaxholm stockholm', 'danzB gotlandS', 'danzB gotlandO', 'gotlandO finnW finnM helsinki', 'sandhamn finnW', 'finnM finnO kronst kotlin leningrad',
  // Britische Inseln und Island
  'pentE pentW hebrid island1 island2 island3 faxa engey reykjavik', 'hebrid stkilda malin nordkanal galloway man anglesey mersey liverpool', 'karmoy shetN faeroer island1', 'bergenA shetN', 'nordN shetN', 'stkilda island2', 'man irisch', 'anglesey irisch tuskar landsend ushant', 'tuskar fastnet', 'landsend kanalW',
  'dover kanalO kanalM kanalW ushant', 'kanalO seine lehavre', 'seine kanalM', 'fastnet island3', 
  // Biskaya, Iberien, Westafrika
  'ushant biskaya abra bilbao', 'ushant finist tejo lissabon', 'abra ortegal finist', 'biskaya ortegal', 'tejo stvincent cadiz gibW', 'stvincent casaA casablanca', 'gibW casaA', 'casaA kanaren palmasA laspalmas', 'stvincent kanaren', 'finist kanaren',
  'palmasA canS blanc dakarA dakar', 'dakarA guineaW palmasC abidA abidjan', 'palmasC dreispitz lagosA', 'abidA dreispitz', 'lagosA lagos', 'lagosA guineaS kap', 'palmasC kap', 'guineaW kap',
  // Mittelmeer
  'gibW gibO alboran palos ibiza barcA barcelona', 'barcA creus lion marseille', 'lion hyeres genA genua', 'barcA hyeres', 'ibiza lion', 'genA korsN elba tyrrh trapani capbon', 'tyrrh strom faro messina messS ionisch', 'hyeres korsN', 'hyeres sardW tunis', 'lion sardW', 'barcA tunis', 'ibiza algA', 'lion menorcaO algA', 'menorcaO tunis',
  'alboran algA algier', 'algA tunis capbon sizS malta ionisch matapan maleas myrto piraeusA piraeus', 'malta kretaS', 'messS kretaS', 'ionisch kretaS', 'matapan kretaW kretaS', 'palos algA', 'myrto sunion', 'piraeusA sunion kafireas lemnos dardW dardS canakkale dardM dardN dardO marmaraW marmara yesil istanbul haydar bebek bospor sariyer bosN schwarz odessaA odessa',
  'maleas kretaW', 'kretaS alexA alexandria', 'kretaS nil', 'kretaS portsaid', 'alexA nil portsaid', 'lemnos aegO1 aegO2 naxosO amorgos aegO3 kasos nil', 'sunion kythnos aegO2', 'kasos alexA',
  // Rotes Meer, Arabien, Indien
  'suez suezGolf jubal rotN rotM rotS bab aden golfAden sokotra', 'aden somaliaN', 'golfAden somaliaN hafun somaliaO kenia mombasaA mombasa', 'sokotra hadd oman hormuz golfS golfM kuwaitA kuwaitB kuwait', 'golfS dubaiA dubai', 'golfM dohaA doha', 'dubaiA dohaA', 'golfAden salalah masirah hadd',
  'hadd gujarat bombayA bombayB bombay', 'oman gujarat', 'sokotra gujarat', 'sokotra bombayA', 'bombayA malabar comorin colomboA colombo', 'comorin galle', 'sokotra achtgrad comorin', 'achtgrad dondra', 'hadd achtgrad', 'hadd malabar', 'colomboA galle dondra hamban lankaO bengalen chittA chittagong', 'dondra nikobar', 'lankaO nikobar', 'bengalen sombrero nikobar',
  'nikobar malN malM malS singW singapur singO', 'somaliaO achtgrad', 'mombasaA achtgrad', 'kenia achtgrad',
  // Afrika Ost und Kap
  'kenia mosN mosM mosS durbanA durban', 'mombasaA mosN', 'durbanA eastlon stfranz agulhas kap kapA kapstadt', 'hadd somaliaO madagN madagO madagS agulhas', 'hadd madagN', 'achtgrad madagN', 'dondra madagO', 'durbanA madagS', 'madagS sundaW', 'agulhas sundaW', 'dondra sundaW', 'durbanA sundaW',
  // Südostasien
  'singO scsS scsM scsN hkA lamma hongkong', 'singO bintanO', 'scsS siamM siamN bangkok', 'scsM mekong canGio locTau canGioN nhaBe saigon', 'siamM camau conson mekong', 'camau scsS', 'conson scsM', 'scsS conson', 'scsM manilaA manila', 'bintanO karim belitung javaA jakarta', 'javaA sunda sundaW', 'javaA java1 lombokN makS makN celebes mindanao philO', 'lombokN lombok lombokS', 'lombokN makS',
  'manilaA bolinao luzonW hkA', 'bolinao hkA', 'manilaA scsN', 'luzonW bashi', 'manilaA hkA', 'scsN taiwanS', 'hkA taiwanS taiwanN ecsS shA shanghai', 'scsN luzonW', 'luzonW taiwanS',
  // Ostasien
  'shA cheju koreaS busanA busan', 'cheju osumi shikoku izu tokio uraga honmoku yokohama', 'ecsS cheju', 'taiwanN osumi', 'ecsS osumi', 'bashi taiwanO erabu osumi', 'bashi osumi', 'taiwanO ryukyuS izu', 'bashi ryukyuS', 'busanA koreaS gotoW koshiki osumi', 'taiwanN koreaS', 'tokio boso', 'philO taiwanO', 'philO izu', 'philO mikroN',
  // Pazifik
  'boso aleutS juan fuca juanIn haro boundary saturna georgia burrard lionsgate vancouver', 'boso mendoc', 'boso concep sbarb sbarb2 laA losangeles', 'boso hawaiiN', 'hawaiiN catal laA', 'hawaiiS catal', 'hawaiiS corrientes', 'hawaiiS coiba', 'juan mendoc concep', 'laA catal baja lucas corrientes tehuan nicoya coiba azuero mala panaS', 'aleutS mendoc',
  'hawaiiS philS', 'mikroN hawaiiN', 'mikroN hawaiiS', 'bashi mikroN', 'mikroN boso', 'mala manta elena guayA morro puna guayas guayasN guayaquil', 'elena aguja', 'azuero manta', 'guayA parinas aguja chimbote callaoA callao', 'callaoA nazca valpA valparaiso', 'aguja valpA', 'valpA arauco chiloe penas magW', 'penas magWA hornW horn hornO', 'magWA magW',
  'boso philS salomon koralle byron macquarie sydA heads sydney', 'mikroN salomon', 'philS palauN philO', 'koralle coralN torresO torresW arafura timor rote sumbaS lombokS', 'timor hedA', 'salomon coralN', 'salomon neukalW tasmanN nzNord whang aucklA rangitoto auckland', 'sydA tasmanN', 
  'hedA porthedland', 'hedA lombokS', 'hedA barrow nwCape sharkbay rottnest leeuwin bightS bass howe sydA', 'lombokS barrow', 'lombokS nwCape', 'nwCape sundaW', 'nwCape madagS', 'leeuwin madagS', 'leeuwin agulhas', 'whang coiba', 'whang ostkap pazS', 'sydA hornW', 'whang samoa hawaiiS', 'salomon hawaiiS', 'ostkap valpA', 'sydA stewart pazS hornW', 'whang catal',
  // Nordatlantik
  'montreal varennes contrecoeur lanoraie sorel stpierre yamachiche nicolet troisriv gentilly batiscan deschamb portneuf neuville carouge levis orleans quebec coudres malbaie lorenz2 lorenz1 gaspe honguedo cabot pierre race', 'cabot scatarie sable nantuck nyA narrows newyork', 'race sable', 'race ushant', 'race landsend', 'race fastnet', 'race malin', 'race island3', 'race hebrid', 'race azoren', 'sable azoren', 'nantuck azoren', 'sable landsend', 'sable ushant',
  'nantuck hatteras', 'nyA jersey norfA hampton norfolk', 'nyA hatteras', 'norfA hatteras floridaO floridaS keys tortugas missA neworleans', 'tortugas galvest galvestI houston', 'missA galvest', 'galvest veraA veracruz', 'veraA progreso yucatan', 'missA progreso', 'missA veraA', 'tortugas yucatan', 'keys havA havanna', 'havA tortugas', 'yucatan cayman jamaika', 'missA yucatan', 'galvest yucatan', 'veraA tortugas',
  'azoren finist', 'azoren stvincent', 'azoren tejo', 'azorenN ushant', 'azorenN azoren', 'azorenN finist', 'azorenN race', 'azorenN nantuck', 'azoren hatteras', 'azoren norfA', 'azoren monaN monaS', 'azoren caicos', 'azoren bahamaN floridaO', 'hatteras bahamaN bahamaO caicos', 'hatteras bahamaO', 'caicos inagua windward jamaika colon', 'nyA bahamaO', 'nantuck bahamaO', 'yucatan colon', 'havA cardenas altbahama holguin maisi windward', 'keys cardenas',
  'monaS colon', 'monaS cartA cartagena', 'monaS guajira venezG maraA sancarlos toas zulia maracaibo', 'guajira cartA colon', 'jamaika cartA', 'jamaika guajira', 'guajira tobago', 'monaS tobago', 'monaN kanaren', 'monaN stvincent', 'monaN ushant', 'monaN fastnet', 'monaN race', 'caicos ushant', 'caicos kanaren', 'monaN antillen kapverden dakarA', 
  // Südatlantik
  'tobago saoroque recife abrolhos vitoA vitoria', 'vitoA cabofrio santosA santos', 'santosA riogr plata plataIn buenosaires', 'cabofrio riogr', 'plata patag magO magN0 magN1 magN2 magM magF magM2 magI magM3 magL magM4 magW', 'patag hornO', 'plata hornO', 'hornO kap', 'hornO agulhas',
  'recife verde kanW', 'kanW finist', 'kanW ushant', 'kanW stvincent', 'recife dakarA', 'saoroque dakarA', 'recife kap', 'abrolhos kap', 'cabofrio kap', 'santosA kap', 'plata kap', 'recife palmasC', 'saoroque antillen', 'saoroque hatteras', 'saoroque nantuck', 'recife guineaS', 'tobago dakarA', 'verde dakarA', 'cabofrio palmasC',
  // Nordostpassage bis zum Eis
  'bergenA stad lofoten tromso nordkap', 'bering norton beringS aleutS', 'beringS kamtsch boso', 'kamtsch aleutS',
];

export type Passage = 'suez' | 'panama' | 'kiel' | 'polar';

/** Abschnitte mit eigenen Regeln: Gebühren, Größengrenzen, zeitweise gesperrt. */
export const PASSAGES: readonly { kind: Passage; chain: string }[] = [
  { kind: 'suez', chain: 'portsaid suez' },
  { kind: 'panama', chain: 'colon panaS' },
  { kind: 'kiel', chain: 'brunsb kielH' },
  { kind: 'polar', chain: 'nordkap barents sewer wilkiW tscheljuskin wilkiO laptew neusib neusibO ostsib long tschuk bering' },
];

export const PASSAGE_NAME: Record<Passage, string> = {
  suez: 'Suezkanal',
  panama: 'Panamakanal',
  kiel: 'Nord-Ostsee-Kanal',
  polar: 'Nordostpassage',
};
