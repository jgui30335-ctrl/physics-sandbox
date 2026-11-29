// Every tuning number, size and colour in one place. The playfield is a fixed
// 1280x662 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size.
export const FIELD = { width: 1280, height: 632, groundY: 576 };

// The simulation's fixed step, in seconds: 60 updates a second whatever the
// display's rate. Each step runs SUBSTEPS passes with ITERATIONS constraint
// relaxations each, which is what keeps stacks standing.
export const STEP = 1 / 60;
export const SUBSTEPS = 4;
export const ITERATIONS = 8;
export const GRAVITY = 700;

// Placement snaps to this grid, in pixels.
export const GRID = 20;

// The gap in the ground for the bridge challenge.
export const GAP = { x0: 540, x1: 740 };

// The flag the vehicle must reach.
export const FLAG_X = 1150;

// How long the bridge must hold the steel ball, and how long a vehicle run lasts.
export const BRIDGE_HOLD_SECONDS = 3;
export const VEHICLE_TIME_LIMIT = 15;

// Demolition: bombs per run, and how far a blast reaches.
export const BOMBS_PER_RUN = 3;
export const BLAST_RADIUS = 190;

// Parts the player can place. invMass is per particle (1 = lightest); breakAt is
// the stretch ratio at which a constraint snaps. A box has 4 corner particles.
export const PARTS = {
  woodBlock: { id: 'woodBlock', label: '木块', key: '1', kind: 'box', w: 60, h: 60, material: 'wood', invMass: 0.4, breakAt: 0.16 },
  woodPlank: { id: 'woodPlank', label: '木板', key: '2', kind: 'box', w: 120, h: 20, material: 'wood', invMass: 0.45, breakAt: 0.25 },
  metalBlock: { id: 'metalBlock', label: '铁块', key: '3', kind: 'box', w: 60, h: 60, material: 'metal', invMass: 0.18, breakAt: 0.32 },
  ball: { id: 'ball', label: '圆球', key: '4', kind: 'ball', r: 18, material: 'ball', invMass: 0.55 },
  wheel: { id: 'wheel', label: '轮子', key: '5', kind: 'wheel', r: 24, material: 'wheel', invMass: 0.45 },
  rope: { id: 'rope', label: '绳索', key: '6', kind: 'rope', material: 'rope', invMass: 0.9, breakAt: 0.28 },
};

// The heavy steel ball the bridge must hold, and the wrecking ball in free play.
export const STEEL_BALL = { r: 26, invMass: 0.18 };
export const WRECKING_BALL = { r: 30, invMass: 0.08 };

// Modes, in the order their tabs appear.
export const MODES = [
  { id: 'free', label: '自由搭建', goal: '自由搭建：随心搭，点「测试」扔个大铁球砸一砸。' },
  { id: 'bridge', label: '搭桥', goal: '搭桥：在断口上搭桥，点「测试」放下铁球，桥撑住 3 秒就赢。' },
  { id: 'vehicle', label: '造车', goal: '造车：用方块和轮子拼一辆车，点「出发」开到旗子那里。' },
  { id: 'demolition', label: '拆塔', goal: '拆塔：3 颗炸弹，把右边的塔炸倒。点一处放炸弹。' },
];

export const PALETTE = {
  backdrop: '#0e1420',
  skyTop: '#7ec8f7',
  skyBottom: '#dcefff',
  sun: '#ffd94d',
  cloud: '#ffffff',
  groundTop: '#69b455',
  groundDirt: '#8a5a33',
  groundDark: '#6b4423',
  pit: '#1c2733',
  wood: '#b07a3e',
  woodDark: '#8a5a26',
  woodLight: '#d9a05b',
  metal: '#9aa5b1',
  metalDark: '#6b7683',
  metalLight: '#d4dce3',
  ball: '#e5534b',
  ballLight: '#ff8a7a',
  wheelTire: '#2b2f36',
  wheelHub: '#c8ccd2',
  rope: '#d8c08a',
  dustWood: '#c9a06a',
  dustMetal: '#b9c2cc',
  dustStone: '#8f8f8f',
  panel: '#1c2534',
  panelEdge: '#33405a',
  text: '#eef1f5',
  muted: '#9aa7bd',
  accent: '#f2c94c',
  good: '#4ade80',
  bad: '#f87171',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", "Noto Sans SC", sans-serif';
