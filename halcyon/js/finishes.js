// Colourways shared by the DOM (swatches, toast) and the 3D scene.
// Kept free of three.js so the UI can render before WebGL loads.

export const FINISHES = {
  graphite: {
    label: 'Graphite',
    note: 'Anodised aluminium, black steel',
    swatch: '#36373b',
    shell: '#2a2b2e',
    cap: '#1a1b1d',
    metal: '#8f9298',
    soft: '#161618',
    band: '#1d1d20',
    sheen: '#4a4a50',
    rough: 0.34,
    metalness: 0.35,
  },
  sand: {
    label: 'Sand',
    note: 'Bead-blasted, warm grey leather',
    swatch: '#cbbea6',
    shell: '#cfc2aa',
    cap: '#b3a58c',
    metal: '#dcd6ca',
    soft: '#8b7e6b',
    band: '#a69780',
    sheen: '#e8dcc6',
    rough: 0.42,
    metalness: 0.18,
  },
  moss: {
    label: 'Moss',
    note: 'Deep olive, brushed nickel',
    swatch: '#535c47',
    shell: '#4f5843',
    cap: '#3b4332',
    metal: '#b4b5a7',
    soft: '#2b3125',
    band: '#373e30',
    sheen: '#7d876c',
    rough: 0.36,
    metalness: 0.3,
  },
  ice: {
    label: 'Ice',
    note: 'Frosted white, polished steel',
    swatch: '#dde2e5',
    shell: '#dde2e5',
    cap: '#c4cbd0',
    metal: '#eef0f1',
    soft: '#a3adb4',
    band: '#b9c1c6',
    sheen: '#ffffff',
    rough: 0.4,
    metalness: 0.12,
  },
};

export const FINISH_ORDER = ['graphite', 'sand', 'moss', 'ice'];
