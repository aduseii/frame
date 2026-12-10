export type LayoutCell = {
  col: number;
  row: number;
  colSpan: number;
  rowSpan: number;
};

export type Pt = { x: number; y: number };

export type LayoutDef = {
  id: string;
  slots: (typeof SLOT_COUNTS)[number];
  label: string;
  cols: number;
  rows: number;
  cells: LayoutCell[];
  /** Normalized 0–1 polygons. When set, slots are clip-path splits instead of a grid. */
  clips?: [number, number][][];
  /** Skip the gap inset so neighboring clips stay flush. */
  flush?: boolean;
  reactionInset?: boolean;
};

export type AspectDef = {
  id: string;
  label: string;
  w: number;
  h: number;
};

export type Rect = { x: number; y: number; w: number; h: number };

function grid(
  id: string,
  slots: LayoutDef["slots"],
  label: string,
  cols: number,
  rows: number,
  cells: LayoutCell[],
): LayoutDef {
  return { id, slots, label, cols, rows, cells };
}

function split(
  slots: LayoutDef["slots"],
  id: string,
  label: string,
  clips: [number, number][][],
): LayoutDef {
  return {
    id,
    slots,
    label,
    cols: 1,
    rows: 1,
    cells: clips.map(() => ({ col: 1, row: 1, colSpan: 1, rowSpan: 1 })),
    clips,
  };
}

function web5(r: number): [number, number][][] {
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const x0 = round(0.5 - r);
  const x1 = round(0.5 + r);
  const y0 = round(0.5 - r);
  const y1 = round(0.5 + r);
  const tl: [number, number] = [x0, y0];
  const tr: [number, number] = [x1, y0];
  const br: [number, number] = [x1, y1];
  const bl: [number, number] = [x0, y1];
  return [
    [tl, tr, br, bl],
    [tl, [0, 0], [1, 0], tr],
    [tr, [1, 0], [1, 1], br],
    [br, [1, 1], [0, 1], bl],
    [bl, [0, 1], [0, 0], tl],
  ];
}

function slashBands(n: number, shift: number, flip = false): [number, number][][] {
  const step = 1 / n;
  return Array.from({ length: n }, (_, i) => {
    const topL = i * step;
    const topR = (i + 1) * step;
    let botL = flip ? topL - shift : topL + shift;
    let botR = flip ? topR - shift : topR + shift;
    if (i === 0) botL = 0;
    if (i === n - 1) botR = 1;
    botL = Math.min(1, Math.max(0, botL));
    botR = Math.min(1, Math.max(0, botR));
    return [
      [topL, 0],
      [topR, 0],
      [botR, 1],
      [botL, 1],
    ];
  });
}

function slant(id: string, label: string, left: number, right: number): LayoutDef {
  return {
    ...split(2, id, label, [
      [
        [0, 0],
        [1, 0],
        [1, right],
        [0, left],
      ],
      [
        [0, left],
        [1, right],
        [1, 1],
        [0, 1],
      ],
    ]),
    flush: true,
  };
}

function split3(id: string, label: string, clips: [number, number][][]): LayoutDef {
  return split(3, id, label, clips);
}

function gridCells(
  id: string,
  slots: LayoutDef["slots"],
  label: string,
  cols: number,
  rows: number,
  areas = Array.from({ length: slots }, (_, i) => [Math.floor(i / cols) + 1, (i % cols) + 1, 1, 1]),
): LayoutDef {
  return grid(
    id,
    slots,
    label,
    cols,
    rows,
    areas.map(([row, col, rowSpan, colSpan]) => ({
      row: row!,
      col: col!,
      rowSpan: rowSpan!,
      colSpan: colSpan!,
    })),
  );
}

function slantRows(slots: number, up = false): [number, number][][] {
  const offset = (up ? -0.3 : 0.3) / slots;
  const edge = (i: number, side: number) =>
    i === 0 || i === slots ? i / slots : i / slots + side * offset;
  return Array.from({ length: slots }, (_, i) => [
    [0, edge(i, -1)],
    [1, edge(i, 1)],
    [1, edge(i + 1, 1)],
    [0, edge(i + 1, -1)],
  ]);
}

function posterColumns(edges: number[]): [number, number][][] {
  return edges.slice(1).map((right, i) => [
    [edges[i]!, 0],
    [right, 0],
    [right, 1],
    [edges[i]!, 1],
  ]);
}

const reactionLayout: LayoutDef = {
  ...split(2, "2reaction", "2 reaction", [
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    [
      [0.55, 0.55],
      [0.95, 0.55],
      [0.95, 0.95],
      [0.55, 0.95],
    ],
  ]),
  reactionInset: true,
};

export const LAYOUTS: LayoutDef[] = [
  reactionLayout,
  split(2, "2slant-bands", "2 slant bands", slantRows(2)),
  split(2, "2poster", "2 poster", posterColumns([0, 0.68, 1])),
  split(3, "3poster", "3 poster", posterColumns([0, 0.22, 0.78, 1])),
  split(4, "4slant-bands", "4 slant bands", slantRows(4)),
  split(4, "4slant-up", "4 slant up", slantRows(4, true)),
  gridCells("4mosaic", 4, "4 mosaic", 3, 2, [
    [1, 1, 2, 1],
    [1, 2, 1, 2],
    [2, 2, 1, 1],
    [2, 3, 1, 1],
  ]),
  gridCells("4story", 4, "4 story", 2, 3, [
    [1, 1, 2, 1],
    [1, 2, 1, 1],
    [2, 2, 1, 1],
    [3, 1, 1, 2],
  ]),
  gridCells("5mosaic", 5, "5 mosaic", 2, 6, [
    [1, 1, 3, 1],
    [1, 2, 2, 1],
    [3, 2, 2, 1],
    [4, 1, 3, 1],
    [5, 2, 2, 1],
  ]),
  split(5, "5slant-bands", "5 slant bands", slantRows(5)),
  gridCells("5story", 5, "5 story", 3, 3, [
    [1, 1, 1, 3],
    [2, 1, 1, 1],
    [2, 2, 1, 1],
    [2, 3, 1, 1],
    [3, 1, 1, 3],
  ]),
  gridCells("5puzzle", 5, "5 puzzle", 3, 3, [
    [1, 1, 1, 2],
    [1, 3, 2, 1],
    [2, 1, 2, 1],
    [2, 2, 1, 1],
    [3, 2, 1, 2],
  ]),
  split(6, "6slant-bands", "6 slant bands", slantRows(6)),
  gridCells("6magazine", 6, "6 magazine", 6, 3, [
    [1, 1, 1, 2],
    [1, 3, 1, 4],
    [2, 1, 2, 2],
    [2, 3, 1, 2],
    [2, 5, 1, 2],
    [3, 3, 1, 4],
  ]),
  gridCells("8brick", 8, "8 brick", 4, 3, [
    [1, 1, 1, 2],
    [1, 3, 1, 1],
    [1, 4, 1, 1],
    [2, 1, 1, 1],
    [2, 2, 1, 2],
    [2, 4, 1, 1],
    [3, 1, 1, 2],
    [3, 3, 1, 2],
  ]),
  gridCells("9", 9, "9 grid", 3, 3),
  gridCells("12", 12, "12 grid", 3, 4),
  grid("2h", 2, "2 across", 2, 1, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
  ]),
  grid("2v", 2, "2 stacked", 1, 2, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
  ]),
  split(2, "2slash", "2 slash", [
    [
      [0, 0],
      [0.4, 0],
      [0.58, 1],
      [0, 1],
    ],
    [
      [0.4, 0],
      [1, 0],
      [1, 1],
      [0.58, 1],
    ],
  ]),
  split(2, "2slash-flip", "2 slash flip", [
    [
      [0, 0],
      [0.6, 0],
      [0.42, 1],
      [0, 1],
    ],
    [
      [0.6, 0],
      [1, 0],
      [1, 1],
      [0.42, 1],
    ],
  ]),
  split(2, "2steep", "2 steep", [
    [
      [0, 0],
      [0.62, 0],
      [0.28, 1],
      [0, 1],
    ],
    [
      [0.62, 0],
      [1, 0],
      [1, 1],
      [0.28, 1],
    ],
  ]),
  split(2, "2steep-flip", "2 steep flip", [
    [
      [0, 0],
      [0.38, 0],
      [0.72, 1],
      [0, 1],
    ],
    [
      [0.38, 0],
      [1, 0],
      [1, 1],
      [0.72, 1],
    ],
  ]),
  split(2, "2diag", "2 diagonal", [
    [
      [0, 0],
      [1, 0],
      [0, 1],
    ],
    [
      [1, 0],
      [1, 1],
      [0, 1],
    ],
  ]),
  split(2, "2diag-flip", "2 diagonal flip", [
    [
      [0, 0],
      [1, 0],
      [1, 1],
    ],
    [
      [0, 0],
      [1, 1],
      [0, 1],
    ],
  ]),
  split(2, "2peak", "2 peak", [
    [
      [0, 0],
      [1, 0],
      [1, 0.36],
      [0.5, 0.68],
      [0, 0.36],
    ],
    [
      [0, 0.36],
      [0.5, 0.68],
      [1, 0.36],
      [1, 1],
      [0, 1],
    ],
  ]),
  split(2, "2valley", "2 valley", [
    [
      [0, 0],
      [1, 0],
      [1, 0.64],
      [0.5, 0.32],
      [0, 0.64],
    ],
    [
      [0, 0.64],
      [0.5, 0.32],
      [1, 0.64],
      [1, 1],
      [0, 1],
    ],
  ]),
  split(2, "2step", "2 step", [
    [
      [0, 0],
      [1, 0],
      [1, 0.42],
      [0.5, 0.42],
      [0.5, 1],
      [0, 1],
    ],
    [
      [0.5, 0.42],
      [1, 0.42],
      [1, 1],
      [0.5, 1],
    ],
  ]),
  split(2, "2step-flip", "2 step flip", [
    [
      [0, 0],
      [0.5, 0],
      [0.5, 0.58],
      [0, 0.58],
    ],
    [
      [0.5, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0.58],
      [0.5, 0.58],
    ],
  ]),
  split(2, "2wide", "2 wide left", [
    [
      [0, 0],
      [0.66, 0],
      [0.66, 1],
      [0, 1],
    ],
    [
      [0.66, 0],
      [1, 0],
      [1, 1],
      [0.66, 1],
    ],
  ]),
  split(2, "2banner", "2 banner", [
    [
      [0, 0],
      [1, 0],
      [1, 0.64],
      [0, 0.64],
    ],
    [
      [0, 0.64],
      [1, 0.64],
      [1, 1],
      [0, 1],
    ],
  ]),
  slant("2slant", "2 slant", 0.49, 0.33),
  grid("3hero", 3, "3 feature", 2, 2, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 2 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 2, colSpan: 1, rowSpan: 1 },
  ]),
  grid("3hero-r", 3, "3 feature right", 2, 2, [
    { col: 2, row: 1, colSpan: 1, rowSpan: 2 },
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
  ]),
  grid("3col", 3, "3 across", 3, 1, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 1, colSpan: 1, rowSpan: 1 },
  ]),
  grid("3stack", 3, "3 stacked", 1, 3, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 3, colSpan: 1, rowSpan: 1 },
  ]),
  split3("3slant", "3 slant", [
    [
      [0, 0],
      [1, 0],
      [1, 0.433],
      [0, 0.233],
    ],
    [
      [0, 0.233],
      [1, 0.433],
      [1, 0.767],
      [0, 0.567],
    ],
    [
      [0, 0.567],
      [1, 0.767],
      [1, 1],
      [0, 1],
    ],
  ]),
  grid("3bottom", 3, "3 banner", 2, 2, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 2, rowSpan: 1 },
  ]),
  grid("3top", 3, "3 top", 2, 2, [
    { col: 1, row: 1, colSpan: 2, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 2, colSpan: 1, rowSpan: 1 },
  ]),
  split3("3slash", "3 slash", [
    [
      [0, 0],
      [0.24, 0],
      [0.4, 1],
      [0, 1],
    ],
    [
      [0.24, 0],
      [0.62, 0],
      [0.78, 1],
      [0.4, 1],
    ],
    [
      [0.62, 0],
      [1, 0],
      [1, 1],
      [0.78, 1],
    ],
  ]),
  split3("3slash-steep", "3 slash steep", [
    [
      [0, 0],
      [0.42, 0],
      [0.18, 1],
      [0, 1],
    ],
    [
      [0.42, 0],
      [0.72, 0],
      [0.48, 1],
      [0.18, 1],
    ],
    [
      [0.72, 0],
      [1, 0],
      [1, 1],
      [0.48, 1],
    ],
  ]),
  split3("3bands", "3 bands", [
    [
      [0, 0],
      [0.34, 0],
      [0.22, 1],
      [0, 1],
    ],
    [
      [0.34, 0],
      [0.66, 0],
      [0.54, 1],
      [0.22, 1],
    ],
    [
      [0.66, 0],
      [1, 0],
      [1, 1],
      [0.54, 1],
    ],
  ]),
  split3("3wide-r", "3 wide right", [
    [
      [0, 0],
      [0.2, 0],
      [0.34, 1],
      [0, 1],
    ],
    [
      [0.2, 0],
      [0.46, 0],
      [0.6, 1],
      [0.34, 1],
    ],
    [
      [0.46, 0],
      [1, 0],
      [1, 1],
      [0.6, 1],
    ],
  ]),
  split3("3flag", "3 flag", [
    [
      [0, 0],
      [0.7, 0],
      [0.52, 1],
      [0, 1],
    ],
    [
      [0.7, 0],
      [1, 0],
      [1, 0.58],
      [0.61, 0.5],
    ],
    [
      [0.61, 0.5],
      [1, 0.58],
      [1, 1],
      [0.52, 1],
    ],
  ]),
  split3("3flag-flip", "3 flag flip", [
    [
      [0, 0],
      [0.48, 0],
      [0.66, 1],
      [0, 1],
    ],
    [
      [0.48, 0],
      [1, 0],
      [1, 0.46],
      [0.574, 0.52],
    ],
    [
      [0.574, 0.52],
      [1, 0.46],
      [1, 1],
      [0.66, 1],
    ],
  ]),
  split3("3zigzag", "3 zigzag", [
    [
      [0, 0],
      [0.72, 0],
      [0.28, 0.58],
      [0, 0.5],
    ],
    [
      [0.72, 0],
      [1, 0],
      [1, 0.7],
      [0.28, 0.58],
    ],
    [
      [0, 0.5],
      [0.28, 0.58],
      [1, 0.7],
      [1, 1],
      [0, 1],
    ],
  ]),
  grid("4", 4, "4 grid", 2, 2, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 2, colSpan: 1, rowSpan: 1 },
  ]),
  grid("4h", 4, "4 across", 4, 1, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 4, row: 1, colSpan: 1, rowSpan: 1 },
  ]),
  grid("4v", 4, "4 stacked", 1, 4, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 4, colSpan: 1, rowSpan: 1 },
  ]),
  grid("4feature", 4, "4 feature", 2, 3, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 3 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 3, colSpan: 1, rowSpan: 1 },
  ]),
  grid("4feature-r", 4, "4 feature right", 2, 3, [
    { col: 2, row: 1, colSpan: 1, rowSpan: 3 },
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 3, colSpan: 1, rowSpan: 1 },
  ]),
  grid("4top", 4, "4 top", 3, 2, [
    { col: 1, row: 1, colSpan: 3, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 2, colSpan: 1, rowSpan: 1 },
  ]),
  grid("4banner", 4, "4 banner", 3, 2, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 3, rowSpan: 1 },
  ]),
  split(4, "4slash", "4 slash", slashBands(4, 0.16)),
  split(4, "4slash-flip", "4 slash flip", slashBands(4, 0.16, true)),
  split(4, "4steep", "4 steep", slashBands(4, 0.28)),
  split(4, "4pie", "4 pie", [
    [
      [0.5, 0.5],
      [0.5, 0],
      [1, 0],
      [1, 0.5],
    ],
    [
      [0.5, 0.5],
      [1, 0.5],
      [1, 1],
      [0.5, 1],
    ],
    [
      [0.5, 0.5],
      [0.5, 1],
      [0, 1],
      [0, 0.5],
    ],
    [
      [0.5, 0.5],
      [0, 0.5],
      [0, 0],
      [0.5, 0],
    ],
  ]),
  split(5, "5web", "5 web", web5(0.22)),
  split(5, "5web-wide", "5 web wide", web5(0.14)),
  grid("5h", 5, "5 across", 5, 1, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 4, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 5, row: 1, colSpan: 1, rowSpan: 1 },
  ]),
  grid("5v", 5, "5 stacked", 1, 5, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 4, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 5, colSpan: 1, rowSpan: 1 },
  ]),
  grid("5feature", 5, "5 feature", 2, 4, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 4 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 4, colSpan: 1, rowSpan: 1 },
  ]),
  grid("5feature-r", 5, "5 feature right", 2, 4, [
    { col: 2, row: 1, colSpan: 1, rowSpan: 4 },
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 4, colSpan: 1, rowSpan: 1 },
  ]),
  grid("5top", 5, "5 top", 4, 2, [
    { col: 1, row: 1, colSpan: 4, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 4, row: 2, colSpan: 1, rowSpan: 1 },
  ]),
  grid("5banner", 5, "5 banner", 4, 2, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 4, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 4, rowSpan: 1 },
  ]),
  grid("5pair", 5, "5 pair", 6, 2, [
    { col: 1, row: 1, colSpan: 3, rowSpan: 1 },
    { col: 4, row: 1, colSpan: 3, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 2, rowSpan: 1 },
    { col: 3, row: 2, colSpan: 2, rowSpan: 1 },
    { col: 5, row: 2, colSpan: 2, rowSpan: 1 },
  ]),
  split(5, "5slash", "5 slash", slashBands(5, 0.14)),
  grid("6h", 6, "6 wide", 3, 2, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 2, colSpan: 1, rowSpan: 1 },
  ]),
  grid("6v", 6, "6 tall", 2, 3, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 3, colSpan: 1, rowSpan: 1 },
  ]),
  grid("6across", 6, "6 across", 6, 1, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 4, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 5, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 6, row: 1, colSpan: 1, rowSpan: 1 },
  ]),
  grid("6stack", 6, "6 stacked", 1, 6, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 4, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 5, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 6, colSpan: 1, rowSpan: 1 },
  ]),
  grid("6pair", 6, "6 pair", 4, 2, [
    { col: 1, row: 1, colSpan: 2, rowSpan: 1 },
    { col: 3, row: 1, colSpan: 2, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 4, row: 2, colSpan: 1, rowSpan: 1 },
  ]),
  grid("6pair-b", 6, "6 pair bottom", 4, 2, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 4, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 2, rowSpan: 1 },
    { col: 3, row: 2, colSpan: 2, rowSpan: 1 },
  ]),
  grid("6feature", 6, "6 feature", 3, 3, [
    { col: 1, row: 1, colSpan: 2, rowSpan: 2 },
    { col: 3, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 3, colSpan: 1, rowSpan: 1 },
  ]),
  grid("6feature-r", 6, "6 feature right", 3, 3, [
    { col: 2, row: 1, colSpan: 2, rowSpan: 2 },
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 3, colSpan: 1, rowSpan: 1 },
  ]),
  split(6, "6slash", "6 slash", slashBands(6, 0.12)),
  split(6, "6slash-flip", "6 slash flip", slashBands(6, 0.12, true)),
  grid("8h", 8, "8 wide", 4, 2, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 4, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 4, row: 2, colSpan: 1, rowSpan: 1 },
  ]),
  grid("8v", 8, "8 tall", 2, 4, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 4, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 4, colSpan: 1, rowSpan: 1 },
  ]),
  grid("8across", 8, "8 across", 8, 1, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 4, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 5, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 6, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 7, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 8, row: 1, colSpan: 1, rowSpan: 1 },
  ]),
  grid("8stack", 8, "8 stacked", 1, 8, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 4, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 5, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 6, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 7, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 8, colSpan: 1, rowSpan: 1 },
  ]),
  grid("8feature", 8, "8 feature", 4, 3, [
    { col: 1, row: 1, colSpan: 2, rowSpan: 2 },
    { col: 3, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 4, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 4, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 3, colSpan: 2, rowSpan: 1 },
    { col: 3, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 4, row: 3, colSpan: 1, rowSpan: 1 },
  ]),
  grid("8feature-r", 8, "8 feature right", 4, 3, [
    { col: 3, row: 1, colSpan: 2, rowSpan: 2 },
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 2, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 3, colSpan: 2, rowSpan: 1 },
  ]),
  grid("8bands", 8, "8 bands", 4, 3, [
    { col: 1, row: 1, colSpan: 2, rowSpan: 1 },
    { col: 3, row: 1, colSpan: 2, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 2, rowSpan: 1 },
    { col: 3, row: 2, colSpan: 2, rowSpan: 1 },
    { col: 1, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 3, colSpan: 1, rowSpan: 1 },
    { col: 4, row: 3, colSpan: 1, rowSpan: 1 },
  ]),
  grid("8bands-b", 8, "8 bands bottom", 4, 3, [
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 2, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 3, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 4, row: 1, colSpan: 1, rowSpan: 1 },
    { col: 1, row: 2, colSpan: 2, rowSpan: 1 },
    { col: 3, row: 2, colSpan: 2, rowSpan: 1 },
    { col: 1, row: 3, colSpan: 2, rowSpan: 1 },
    { col: 3, row: 3, colSpan: 2, rowSpan: 1 },
  ]),
  split(8, "8slash", "8 slash", slashBands(8, 0.08)),
  split(8, "8slash-flip", "8 slash flip", slashBands(8, 0.08, true)),
  split(8, "8pie", "8 pie", [
    [
      [0.5, 0.5],
      [0.5, 0],
      [1, 0],
    ],
    [
      [0.5, 0.5],
      [1, 0],
      [1, 0.5],
    ],
    [
      [0.5, 0.5],
      [1, 0.5],
      [1, 1],
    ],
    [
      [0.5, 0.5],
      [1, 1],
      [0.5, 1],
    ],
    [
      [0.5, 0.5],
      [0.5, 1],
      [0, 1],
    ],
    [
      [0.5, 0.5],
      [0, 1],
      [0, 0.5],
    ],
    [
      [0.5, 0.5],
      [0, 0.5],
      [0, 0],
    ],
    [
      [0.5, 0.5],
      [0, 0],
      [0.5, 0],
    ],
  ]),
];

export const SLOT_COUNTS = [2, 3, 4, 5, 6, 8, 9, 12] as const;

export const DEFAULT_LAYOUT_ID: Record<(typeof SLOT_COUNTS)[number], string> = {
  2: "2h",
  3: "3slash",
  4: "4",
  5: "5web",
  6: "6h",
  8: "8h",
  9: "9",
  12: "12",
};

export const ASPECTS: AspectDef[] = [
  { id: "1:1", label: "1:1", w: 1, h: 1 },
  { id: "2:3", label: "2:3", w: 2, h: 3 },
  { id: "4:5", label: "4:5", w: 4, h: 5 },
  { id: "16:9", label: "16:9", w: 16, h: 9 },
  { id: "9:16", label: "9:16", w: 9, h: 16 },
  { id: "4:3", label: "4:3", w: 4, h: 3 },
];

export const BACKGROUNDS = [
  { id: "white", value: "#ffffff", label: "White" },
  { id: "paper", value: "#f3efe8", label: "Paper" },
  { id: "black", value: "#111110", label: "Black" },
  { id: "charcoal", value: "#1c1917", label: "Charcoal" },
] as const;

export const GAP_REF = 1000;
export const MAX_PHOTOS = Math.max(...SLOT_COUNTS);

export const STYLE_KINDS = {
  rows: "Rows",
  columns: "Columns",
  grid: "Grid",
  slant: "Slant",
  "slant-up": "Slant up",
} as const;

export type StyleKind = keyof typeof STYLE_KINDS;

export function customLayoutId(slots: LayoutDef["slots"], kind: StyleKind, label: string) {
  return `style:${slots}:${kind}:${label.trim().slice(0, 50) || `${slots} photos`}`;
}

export function readCustomLayout(id: string): LayoutDef | undefined {
  const match = /^style:(\d+):([\w-]+):(.{1,50})$/.exec(id);
  if (!match) return;
  const slots = SLOT_COUNTS.find((count) => count === Number(match[1]));
  const kind = match[2];
  const label = match[3]!;
  if (!slots) return;
  switch (kind) {
    case "rows":
      return gridCells(id, slots, label, 1, slots);
    case "columns":
      return gridCells(id, slots, label, slots, 1);
    case "grid": {
      const cols = Math.ceil(Math.sqrt(slots));
      return gridCells(id, slots, label, cols, Math.ceil(slots / cols));
    }
    case "slant":
      return split(slots, id, label, slantRows(slots));
    case "slant-up":
      return split(slots, id, label, slantRows(slots, true));
  }
}

export function getLayout(id: string): LayoutDef {
  return (
    readCustomLayout(id) ??
    LAYOUTS.find((layout) => layout.id === id) ??
    LAYOUTS.find((layout) => layout.id === "4")!
  );
}

export function parseAspect(id: string): AspectDef | undefined {
  const match = /^(\d+(?:\.\d{1,3})?):(\d+(?:\.\d{1,3})?)$/.exec(id);
  if (!match) return;
  const w = Number(match[1]);
  const h = Number(match[2]);
  if (w <= 0 || h <= 0 || w > 10000 || h > 10000 || w / h < 1 / 20 || w / h > 20) return;
  const label = `${w}:${h}`;
  return { id: label, label, w, h };
}

export function getAspect(id: string): AspectDef {
  return parseAspect(id) ?? ASPECTS[0]!;
}

export function layoutsForSlots(
  slots: number,
  customIds: string[] = [],
  hiddenIds: string[] = [],
): LayoutDef[] {
  return [...LAYOUTS, ...customIds.map(getLayout)].filter(
    (layout) => layout.slots === slots && !hiddenIds.includes(layout.id),
  );
}

export function collageGap(layout: LayoutDef, width: number, height: number, gap: number) {
  const { cols, rows } = layout;
  return Math.min(scaleGap(gap, width), width / cols / 2, height / rows / 2);
}

export function isSplit(layout: LayoutDef): boolean {
  return Boolean(layout.clips && layout.clips.length > 0);
}

function lineIntersect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  x4: number,
  y4: number,
): Pt | null {
  const d = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(d) < 1e-9) return null;
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / d;
  return { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) };
}

export function insetPolygon(points: Pt[], amount: number): Pt[] {
  if (amount <= 0 || points.length < 3) return points;
  const n = points.length;
  let minEdge = Infinity;
  for (let i = 0; i < n; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % n]!;
    minEdge = Math.min(minEdge, Math.hypot(b.x - a.x, b.y - a.y));
  }
  const inset = Math.min(amount, minEdge * 0.25);
  if (inset <= 0) return points;
  const edges = points.map((a, i) => {
    const b = points[(i + 1) % n]!;
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len = Math.hypot(ex, ey) || 1;
    const nx = -ey / len;
    const ny = ex / len;
    return { x: a.x + nx * inset, y: a.y + ny * inset, ex, ey };
  });
  return edges.map((e, i) => {
    const prev = edges[(i - 1 + n) % n]!;
    return (
      lineIntersect(
        prev.x,
        prev.y,
        prev.x + prev.ex,
        prev.y + prev.ey,
        e.x,
        e.y,
        e.x + e.ex,
        e.y + e.ey,
      ) ?? { x: e.x, y: e.y }
    );
  });
}

export function polygonCentroid(pts: Pt[]): Pt {
  let area = 0;
  let cx = 0;
  let cy = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % n]!;
    const cross = a.x * b.y - b.x * a.y;
    area += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  area *= 0.5;
  if (Math.abs(area) < 1e-6) {
    return {
      x: pts.reduce((sum, p) => sum + p.x, 0) / n,
      y: pts.reduce((sum, p) => sum + p.y, 0) / n,
    };
  }
  return { x: cx / (6 * area), y: cy / (6 * area) };
}

export function polygonBBox(pts: Pt[]): Rect {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
}

export function cssPolygon(pts: Pt[]): string {
  return `polygon(${pts.map((p) => `${(p.x * 100).toFixed(3)}% ${(p.y * 100).toFixed(3)}%`).join(", ")})`;
}

export type SplitGeo = {
  rect: Rect;
  clip: Pt[];
  css: string;
  circle?: boolean;
};

export function splitGeometries(
  layout: LayoutDef,
  width: number,
  height: number,
  gap: number,
): SplitGeo[] {
  const clips = layout.clips ?? [];
  return clips.map((norm, index) => {
    if (layout.reactionInset && index === 1) {
      const d = Math.min(width * 0.38, height * 0.8);
      const rect = { x: width * 0.945 - d, y: height - d, w: d, h: d };
      const clip = Array.from({ length: 48 }, (_, i) => {
        const angle = (i * 2 * Math.PI) / 48;
        return {
          x: rect.x + ((1 + Math.cos(angle)) * d) / 2,
          y: rect.y + ((1 + Math.sin(angle)) * d) / 2,
        };
      });
      return { rect, clip, css: "circle(50% at 50% 50%)", circle: true };
    }
    const px = norm.map(([x, y]) => ({ x: x * width, y: y * height }));
    const clip = layout.flush ? px : insetPolygon(px, gap / 2);
    const rect = polygonBBox(clip);
    const local = clip.map((p) => ({
      x: (p.x - rect.x) / rect.w,
      y: (p.y - rect.y) / rect.h,
    }));
    return { rect, clip, css: cssPolygon(local) };
  });
}

export function slotRects(layout: LayoutDef, width: number, height: number, gap: number): Rect[] {
  if (isSplit(layout)) {
    return splitGeometries(layout, width, height, gap).map((g) => g.rect);
  }
  const { cols, rows, cells } = layout;
  const cellW = (width - gap * (cols - 1)) / cols;
  const cellH = (height - gap * (rows - 1)) / rows;
  return cells.map((c) => ({
    x: (c.col - 1) * (cellW + gap),
    y: (c.row - 1) * (cellH + gap),
    w: c.colSpan * cellW + (c.colSpan - 1) * gap,
    h: c.rowSpan * cellH + (c.rowSpan - 1) * gap,
  }));
}

export function scaleGap(gapAtRef: number, width: number): number {
  return (gapAtRef * width) / GAP_REF;
}

export function fitAspect(maxW: number, maxH: number, aw: number, ah: number) {
  if (maxW <= 0 || maxH <= 0) return { w: 0, h: 0 };
  const ar = aw / ah;
  let w = maxW;
  let h = w / ar;
  if (h > maxH) {
    h = maxH;
    w = h * ar;
  }
  return { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) };
}

export type PhotoFrame = {
  naturalWidth: number;
  naturalHeight: number;
  zoom: number;
  panX: number;
  panY: number;
};

export function clampPan(photo: PhotoFrame, slotW: number, slotH: number) {
  const cover = Math.max(slotW / photo.naturalWidth, slotH / photo.naturalHeight);
  const scale = cover * photo.zoom;
  const dw = photo.naturalWidth * scale;
  const dh = photo.naturalHeight * scale;
  const maxX = Math.max(0, (dw - slotW) / 2) / slotW;
  const maxY = Math.max(0, (dh - slotH) / 2) / slotH;
  return {
    panX: Math.min(maxX, Math.max(-maxX, photo.panX)),
    panY: Math.min(maxY, Math.max(-maxY, photo.panY)),
  };
}

export function photoDrawRect(photo: PhotoFrame, slot: Rect): Rect {
  const cover = Math.max(slot.w / photo.naturalWidth, slot.h / photo.naturalHeight);
  const scale = cover * photo.zoom;
  const w = photo.naturalWidth * scale;
  const h = photo.naturalHeight * scale;
  const pan = clampPan(photo, slot.w, slot.h);
  return {
    x: slot.x + (slot.w - w) / 2 + pan.panX * slot.w,
    y: slot.y + (slot.h - h) / 2 + pan.panY * slot.h,
    w,
    h,
  };
}

export function logoPixelSize(
  logo: { width: number; naturalWidth: number; naturalHeight: number },
  canvasW: number,
) {
  const w = logo.width * canvasW;
  const h = w * (logo.naturalHeight / logo.naturalWidth);
  return { w, h };
}

export function placeLogo(
  logo: { width: number; naturalWidth: number; naturalHeight: number },
  canvasW: number,
  canvasH: number,
  corner: "tl" | "tr" | "bl" | "br" | "center",
) {
  const inset = 0.04;
  const { w, h } = logoPixelSize(logo, canvasW);
  const wf = w / canvasW;
  const hf = h / canvasH;
  switch (corner) {
    case "tl":
      return { x: inset, y: inset };
    case "tr":
      return { x: 1 - wf - inset, y: inset };
    case "bl":
      return { x: inset, y: 1 - hf - inset };
    case "br":
      return { x: 1 - wf - inset, y: 1 - hf - inset };
    case "center":
      return { x: (1 - wf) / 2, y: (1 - hf) / 2 };
  }
}

export function isLightColor(hex: string) {
  const raw = hex.replace("#", "");
  if (raw.length !== 6) return true;
  const n = parseInt(raw, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.62;
}
