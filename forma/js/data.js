// Project data and the drawing specs for each project's plates.

const R = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/* ---------- plan generators ---------- */
function rowhousePlan() {
  const walls = [];
  const stairs = [];
  const doors = [];
  const n = 6, hw = 6, depth = 11;
  for (let i = 0; i <= n; i++) walls.push([i * hw, 0, i * hw, depth, 0.24]);
  for (let i = 0; i < n; i++) {
    const x = i * hw;
    walls.push([x, 0, x + 1.2, 0, 0.4], [x + 2.4, 0, x + 6, 0, 0.4]);
    walls.push([x, depth, x + 1.5, depth, 0.4], [x + 4.5, depth, x + 6, depth, 0.4]);
    walls.push([x + 3.4, 4.2, x + 6, 4.2, 0.12]);
    stairs.push([x + 0.5, 4.6, 1.0, 3.4, 12]);
    doors.push([x + 1.2, 0, 1.1, 0]);
  }
  return {
    kind: 'plan', width: 36, height: 11, walls, stairs, doors,
    hatch: [[0, 11.6, 36, 2.4]], entry: [15.8, -1.2],
    caption: 'Fig. 05.C — Ground floor, houses 11 — 16', scale: '1:200',
  };
}

function musicSchoolPlan() {
  const walls = [];
  const hatch = [];
  const doors = [];
  const W = 48, H = 36;
  walls.push([0, 0, W, 0, 0.5], [W, 0, W, H, 0.5], [W, H, 27, H, 0.5], [21, H, 0, H, 0.5], [0, H, 0, 0, 0.5]);
  // practice rooms with light courts between them, along top and bottom
  for (let k = 0; k < 7; k++) {
    const x = 2 + k * 6.4;
    for (const [y0, y1, doorY, a] of [[1.2, 6.4, 6.4, Math.PI], [29.6, 34.8, 29.6, 0]]) {
      if (y0 > 20 && k === 3) continue; // entrance hall
      walls.push([x, y0, x + 4.2, y0, 0.3], [x, y0, x, y1, 0.3], [x + 4.2, y0, x + 4.2, y1, 0.3]);
      walls.push([x, doorY, x + 1.4, doorY, 0.3], [x + 2.4, doorY, x + 4.2, doorY, 0.3]);
      doors.push([x + 2.4, doorY, 1.0, a === 0 ? Math.PI : 0]);
      if (k < 6) hatch.push([x + 4.6, y0, 1.6, y1 - y0]);
    }
  }
  return {
    kind: 'plan', width: W, height: H, walls, hatch, doors,
    rings: [[24, 18, 8, 0.7], [24, 18, 9.4, 0.18]],
    fills: [{ r: [16, 10, 16, 16], tone: 'light' }],
    columns: { nx: 2, ny: 2, x0: 12, y0: 12, dx: 24, dy: 12 },
    entry: [24, 38],
    caption: 'Fig. 04.A — Plan, ground floor', scale: '1:400',
  };
}

function nordhavnPlan() {
  const walls = [
    [0, 0, 28, 0, 0.35], [28, 0, 28, 15, 0.35], [28, 15, 0, 15, 0.35], [0, 15, 0, 0, 0.35],
    [7, 0, 7, 5.8, 0.24], [7, 9.2, 7, 15, 0.24],
    [21, 0, 21, 5.8, 0.24], [21, 9.2, 21, 15, 0.24],
    [11.5, 5.8, 16.5, 5.8, 0.3], [11.5, 9.2, 16.5, 9.2, 0.3], [11.5, 5.8, 11.5, 9.2, 0.3], [16.5, 5.8, 16.5, 9.2, 0.3],
    [7, 5.8, 9.5, 5.8, 0.12], [18.5, 9.2, 21, 9.2, 0.12],
    [3, 9.2, 7, 9.2, 0.12], [21, 5.8, 25, 5.8, 0.12],
  ];
  return {
    kind: 'plan', width: 38, height: 15, walls,
    hatch: [[28.4, 0, 9.4, 15]],
    stairs: [[12, 6.2, 2, 2.6, 9]],
    doors: [[9.5, 5.8, 1, 0], [18.5, 9.2, 1, Math.PI]],
    columns: { nx: 2, ny: 2, x0: 3.5, y0: 4, dx: 21, dy: 7 },
    entry: [14, 17],
    caption: 'Fig. 01.C — Typical floor, level 05', scale: '1:300',
  };
}

function kalkPlan() {
  const walls = [[0, 0, 64, 0, 0.8], [64, 0, 64, 26, 0.8], [64, 26, 36, 26, 0.8], [28, 26, 0, 26, 0.8], [0, 26, 0, 0, 0.8]];
  const ins = [[6, 2.4, 58, 2.4, 0.2], [58, 2.4, 58, 23.6, 0.2], [58, 23.6, 34, 23.6, 0.2], [30, 23.6, 6, 23.6, 0.2], [6, 23.6, 6, 2.4, 0.2]];
  for (let x = 14; x < 58; x += 8.25) ins.push([x, 2.4, x, 9, 0.12]);
  return {
    kind: 'plan', width: 78, height: 26,
    walls: walls.concat(ins),
    fills: [{ r: [6, 2.4, 52, 21.2], tone: 'light' }],
    columns: { nx: 9, ny: 2, x0: 0, y0: 8.5, dx: 8, dy: 9 },
    rings: [[72.5, 13, 2.6, 0.9]],
    stairs: [[44, 12, 3, 6, 14]],
    entry: [32, 28],
    caption: 'Fig. 03.C — Plan, hall and timber insert', scale: '1:500',
  };
}

function kalkSection() {
  const roof = [[0, 10]];
  for (let k = 0; k < 8; k++) { roof.push([(k + 1) * 8.25, 14]); if (k < 7) roof.push([(k + 1) * 8.25, 10]); }
  const beyond = [];
  for (let x = 8.25; x < 66; x += 8.25) beyond.push([[x, 0], [x, 10]]);
  for (let x = 14; x < 50; x += 2.4) beyond.push([[x, 0.4], [x, 4.0]], [[x, 4.4], [x, 8.2]]);
  return {
    kind: 'section', width: 80, height: 40, depth: 3,
    poche: [R(0, -0.6, 66, 0), R(0, 0, 0.8, 10.4), R(65.2, 0, 66, 14.2), R(70, 0, 71, 38), R(74, 0, 75, 38), R(69.4, -1.2, 75.6, 0)],
    strokes: [{ pts: roof, lw: 0.5 }],
    hatch: [R(10, 4.0, 50, 4.4), R(10, 8.2, 50, 8.6), R(10, 0, 10.4, 8.6), R(49.6, 0, 50, 8.6)],
    beyond,
    levels: [0, 4.4, 8.6, 14, 38],
    figure: [56, 0],
    caption: 'Fig. 03.A — Section A—A, hall and kiln chimney', scale: '1:400',
  };
}

export const PROJECTS = [
  {
    id: 'hus-nordhavn', no: '01', name: 'Hus Nordhavn',
    location: 'Sandkaj, Nordhavn', city: 'Copenhagen', year: 2024, typology: 'Residential',
    area: 14200, client: 'Nordhavn Boligfond', status: 'Completed 2024',
    team: 'Holm & Riis Engineers, Tang Landskab',
    lede: '112 homes in six offset volumes on Sandkaj. Every cantilever is the roof terrace of the home beneath it.',
    body: [
      'The site sits at the end of a former container quay, exposed to westerly wind off the Øresund. Rather than a closed perimeter block, we stacked six volumes and shifted their weight around a single stair and lift core, so that every dwelling has a sheltered outdoor room facing either the harbour basin or the evening sun.',
      'The load-bearing volumes are board-marked concrete cast in situ and left untreated. The infill volumes are glazed between thin precast slabs, with window frames in oiled oak. Nothing is clad, and nothing will need replacing for the first forty years.',
    ],
    facts: [
      ['Dwellings', '112, from 54 to 148 m²'],
      ['Structure', 'In-situ concrete core, post-tensioned slabs, cantilevers to 11.5 m'],
      ['Facade', 'Board-marked concrete, oiled oak frames'],
      ['Embodied carbon', '398 kgCO₂e/m², A1—A5'],
      ['Certification', 'DGNB Gold'],
    ],
    plates: [
      {
        kind: 'axo', caption: 'Fig. 01.A — Axonometric, massing', scale: '1:750',
        site: [-14, -6, 50, 36], sun: [0.5, -0.45], figure: [42, 30],
        boxes: [
          { x: 0, y: 6, z: 0, w: 34, d: 16, h: 6.4, tone: 'solid' },
          { x: -3, y: 7, z: 6.4, w: 28, d: 15, h: 9.6, tone: 'glass' },
          { x: 9, y: 4, z: 16, w: 30, d: 13, h: 6.4, tone: 'solid' },
          { x: -2, y: 9, z: 22.4, w: 24, d: 13, h: 9.6, tone: 'glass' },
          { x: 10, y: 5, z: 32, w: 26, d: 11, h: 6.4, tone: 'solid' },
          { x: 4, y: 10, z: 38.4, w: 14, d: 11, h: 6.4, tone: 'glass' },
        ],
      },
      {
        kind: 'elevation', caption: 'Fig. 01.B — South elevation', scale: '1:500',
        width: 64, height: 46, sun: [56, 40, 2.2], figure: [50],
        items: [
          { x: 4, w: 34, base: 0, h: 6.4, tone: 'solid', floor: 3.2, windows: { w: 2.2, h: 2, rows: [0.7, 3.9], cols: 8 } },
          { x: 1, w: 28, base: 6.4, h: 9.6, tone: 'glass', floor: 3.2 },
          { x: 13, w: 30, base: 16, h: 6.4, tone: 'solid', floor: 3.2, windows: { w: 2.2, h: 2, rows: [0.7, 3.9], cols: 7 } },
          { x: 2, w: 24, base: 22.4, h: 9.6, tone: 'glass', floor: 3.2 },
          { x: 14, w: 26, base: 32, h: 6.4, tone: 'solid', floor: 3.2, windows: { w: 2.2, h: 2, rows: [0.7, 3.9], cols: 6 } },
          { x: 8, w: 14, base: 38.4, h: 6.4, tone: 'glass', floor: 3.2 },
        ],
      },
      nordhavnPlan(),
    ],
  },
  {
    id: 'vejle-fjordarkiv', no: '02', name: 'Vejle Fjordarkiv',
    location: 'Havneøen, Vejle', city: 'Vejle', year: 2023, typology: 'Cultural',
    area: 6850, client: 'Vejle Kommune', status: 'Completed 2023',
    team: 'Holm & Riis Engineers, Akustikon Nord',
    lede: 'A regional archive and public reading room on the fjord: 22 km of shelving below the waterline, one long room of daylight above it.',
    body: [
      'The archive holds paper from the 1600s onward and needed a constant climate. We placed the stacks in a sealed concrete vault below grade and used the mass of the building as the climate system: the vault drifts by less than one degree across the year without active cooling.',
      'Above it, a 96-metre reading room is lit through 412 vertical concrete fins, spaced so that no direct sun reaches the tables between April and September. The fins are cast with crushed shell from the fjord in the aggregate, which gives them their pale, slightly warm surface.',
    ],
    facts: [
      ['Shelving', '22.4 km'],
      ['Reading room', '96 × 14 m, 180 seats'],
      ['Structure', 'Concrete vault, steel roof girders at 4.8 m'],
      ['Climate', 'Passive, ±1 °C annual drift'],
      ['Award', 'Danish Concrete Award 2023'],
    ],
    plates: [
      {
        kind: 'elevation', caption: 'Fig. 02.A — Elevation to the fjord', scale: '1:600',
        width: 112, height: 18, water: true, sun: [20, 15, 1.6], figure: [30],
        items: [
          { x: 4, w: 82, base: 0, h: 9, tone: 'deep', fins: 1.6 },
          { x: 86, w: 16, base: 0, h: 16, tone: 'solid', floor: 4 },
          { x: 70, w: 16, base: 0, h: 3.2, tone: 'glass', floor: 3.2 },
        ],
      },
      {
        kind: 'section', caption: 'Fig. 02.B — Section through vault and reading room', scale: '1:250',
        width: 40, height: 11, depth: 9.5,
        voids: [R(2, -8, 38, -0.6)],
        poche: [R(1, -9, 39, -8), R(1, -9, 2, 0), R(38, -9, 39, 0), R(1, -0.6, 39, 0), R(1.2, 0, 1.8, 9), R(38.2, 0, 38.8, 9), R(0, 9, 40, 9.8)],
        beyond: [
          ...Array.from({ length: 15 }, (_, i) => [[4 + i * 2.2, -7.7], [4 + i * 2.2, -1.1]]),
          [[4, -4.4], [36, -4.4]],
          [[8, 0.75], [16, 0.75]], [[22, 0.75], [32, 0.75]],
          ...Array.from({ length: 8 }, (_, i) => [[4.8 * (i + 0.6), 9], [4.8 * (i + 0.6), 8.2]]),
        ],
        levels: [-8, 0, 9.8], figure: [20, 0],
      },
      {
        kind: 'axo', caption: 'Fig. 02.C — Axonometric', scale: '1:1000',
        site: [-10, -16, 102, 26], sun: [0.6, -0.4], figure: [-4, 20],
        boxes: [
          { x: 0, y: 0, z: 0, w: 76, d: 16, h: 9, tone: 'glass', floor: 9 },
          { x: 76, y: -1, z: 0, w: 16, d: 17, h: 16, tone: 'solid', floor: 4 },
        ],
      },
    ],
  },
  {
    id: 'kalkvaerket', no: '03', name: 'Kalkværket',
    location: 'Østre Havn, Aalborg', city: 'Aalborg', year: 2022, typology: 'Workplace',
    area: 9400, client: 'Kalkværket P/S', status: 'Completed 2022',
    team: 'Holm & Riis Engineers, Byggeri & Bevaring',
    lede: 'A 1917 lime works converted into offices for 620 people. We kept the sawtooth roof, the kiln chimney and most of the dust.',
    body: [
      'The original hall was structurally sound and thermally hopeless. Instead of insulating the envelope from the inside and losing the roof structure behind plasterboard, we built a free-standing timber building inside the hall: heated, acoustically closed, and set back 2.4 metres from every historic wall.',
      'The space between old and new stays unheated and is used as a winter garden, a bicycle store and the main circulation. 71 % of the original fabric is retained by mass, and the demolition waste was crushed on site and reused in the new ground slab.',
    ],
    facts: [
      ['Workplaces', '620'],
      ['Retained fabric', '71 % by mass'],
      ['Structure', 'CLT and glulam insert in the existing concrete frame'],
      ['Embodied carbon', '164 kgCO₂e/m²'],
      ['Heritage', 'Listed kiln chimney, 1917'],
    ],
    plates: [
      kalkSection(),
      {
        kind: 'axo', caption: 'Fig. 03.B — Axonometric, hall and chimney', scale: '1:1000',
        site: [-8, -10, 84, 40], sun: [0.55, -0.5], figure: [30, 32],
        boxes: [
          { x: 0, y: 0, z: 0, w: 64, d: 26, h: 12, tone: 'solid', floor: 12 },
          { x: 70, y: 6, z: 0, w: 5, d: 5, h: 38, tone: 'brick', floor: 38 },
          { x: 14, y: 29, z: 0, w: 22, d: 8, h: 8.4, tone: 'glass', floor: 4.2 },
        ],
      },
      kalkPlan(),
    ],
  },
  {
    id: 'taarnby-musikskole', no: '04', name: 'Tårnby Musikskole',
    location: 'Kastrup, Tårnby', city: 'Tårnby', year: 2025, typology: 'Cultural',
    area: 3120, client: 'Tårnby Kommune', status: 'Completed 2025',
    team: 'Akustikon Nord, Holm & Riis Engineers',
    lede: 'A music school for 900 pupils, organised around one round hall, with 24 practice rooms that never share a wall.',
    body: [
      'Acoustic separation usually means heavy walls and closed corridors. We separated the practice rooms with small light courts instead, so that each room has daylight on two sides and the buffer between two instruments is open air.',
      'The round hall at the centre seats 240 and opens to the foyer on concert nights. Its walls are hand-laid yellow brick in a perforated bond, tuned to a reverberation time of 1.4 seconds without any applied acoustic panels.',
    ],
    facts: [
      ['Pupils', '900'],
      ['Hall', '240 seats, RT60 1.4 s'],
      ['Practice rooms', '24, each with two daylit sides'],
      ['Structure', 'Load-bearing brick, timber roof cassettes'],
      ['Brick', 'Hand-moulded, 38 % reclaimed'],
    ],
    plates: [
      musicSchoolPlan(),
      {
        kind: 'axo', caption: 'Fig. 04.B — Axonometric', scale: '1:750',
        site: [-6, -6, 56, 44], sun: [0.5, -0.45], figure: [52, 40],
        boxes: [
          { x: 0, y: 0, z: 0, w: 48, d: 36, h: 4.5, tone: 'brick', floor: 4.5 },
          { x: 15, y: 9, z: 0, w: 18, d: 18, h: 11, tone: 'brick', floor: 11 },
          ...Array.from({ length: 7 }, (_, i) => ({ x: 2 + i * 6.4, y: 1.2, z: 4.5, w: 4.2, d: 4, h: 1.6, tone: 'glass', floor: 1.6 })),
          ...Array.from({ length: 7 }, (_, i) => ({ x: 2 + i * 6.4, y: 30.8, z: 4.5, w: 4.2, d: 4, h: 1.6, tone: 'glass', floor: 1.6 })),
        ],
      },
      {
        kind: 'elevation', caption: 'Fig. 04.C — East elevation', scale: '1:400',
        width: 60, height: 14, sun: [52, 12.5, 1.2], figure: [8],
        items: [
          { x: 6, w: 48, base: 0, h: 4.5, tone: 'brick', windows: { w: 2.4, h: 2.2, rows: [0.9], cols: 7 }, door: { w: 2.4, h: 2.8, at: 0.5 } },
          { x: 21, w: 18, base: 4.5, h: 6.5, tone: 'brick' },
          ...Array.from({ length: 3 }, (_, i) => ({ x: 8 + i * 4.4, w: 3, base: 4.5, h: 1.6, tone: 'glass', floor: 1.6 })),
          ...Array.from({ length: 3 }, (_, i) => ({ x: 40.6 + i * 4.4, w: 3, base: 4.5, h: 1.6, tone: 'glass', floor: 1.6 })),
        ],
      },
    ],
  },
  {
    id: 'bryggens-raekkehuse', no: '05', name: 'Bryggens Rækkehuse',
    location: 'Aarhus Ø, Aarhus', city: 'Aarhus', year: 2020, typology: 'Residential',
    area: 5300, client: 'Bryggen Andelsboligforening', status: 'Completed 2020',
    team: 'Tang Landskab, Nord Tømrer',
    lede: '38 row houses on a harbour pier, built for a housing cooperative that wanted a street rather than a block.',
    body: [
      'Each house is six metres wide and three storeys high, with a pitched roof that turns the attic into a full room. The party walls are 240 mm brick; everything else is timber, and can be changed by the next owner without asking anyone.',
      'The cooperative chose the finishes together over four workshops. The result is one continuous roofline and thirty-eight front doors in thirty-eight colours, which we have come to like very much.',
    ],
    facts: [
      ['Houses', '38, from 128 to 146 m²'],
      ['Plot width', '6.0 m'],
      ['Structure', 'Brick party walls, timber floors and roof'],
      ['Energy', 'Low-energy class 2020'],
      ['Award', 'Arkitekturprisen Aarhus 2021'],
    ],
    plates: [
      {
        kind: 'elevation', caption: 'Fig. 05.A — Street elevation, houses 11 — 20', scale: '1:300',
        width: 70, height: 12, sun: [8, 11, 1], figure: [3],
        items: Array.from({ length: 10 }, (_, i) => ({
          type: 'gable', x: 5 + i * 6, w: 6, base: 0, h: 7.2, ridge: 10.4,
          tone: i % 3 === 1 ? 'light' : 'brick',
          windows: { w: 1.4, h: 1.7, rows: [3.9, 7.4], cols: 2 },
          door: { w: 1.1, h: 2.3, at: i % 2 ? 0.28 : 0.72 },
        })),
      },
      {
        kind: 'section', caption: 'Fig. 05.B — Section through a house', scale: '1:100',
        width: 14, height: 11, depth: 1.6,
        poche: [R(0, -0.4, 12.4, 0), R(0, 0, 0.4, 7.2), R(12, 0, 12.4, 7.2)],
        hatch: [R(0.4, 3.0, 12, 3.3), R(0.4, 6.0, 12, 6.3)],
        strokes: [{ pts: [[-0.5, 6.9], [6.2, 10.6], [12.9, 6.9]], lw: 0.3 }],
        beyond: [
          [[1.2, 0], [3.4, 3.0]], [[1.2, 3.3], [3.4, 6.0]],
          [[0.4, 1.0], [0.4, 2.6]], [[12, 1.0], [12, 2.6]],
          [[8, 0], [8, 2.2], [9.2, 2.2], [9.2, 0]],
        ],
        levels: [0, 3.3, 6.3, 10.6], figure: [5, 0],
      },
      rowhousePlan(),
    ],
  },
];

export const TYPOLOGIES = ['Residential', 'Cultural', 'Workplace'];
