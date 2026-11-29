// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The top tabs switch the mode; the bottom toolbar picks
// the part; the big button runs the mode's test. ?seed=N fixes the random
// stream. ?shot=cover|collapse|bridge|vehicle (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady.
import { FIELD, MODES, PARTS, STEP } from './config.js';
import { createRandom } from './random.js';
import { STATUS_LOST, STATUS_WON, createWorld } from './world.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

// A failed script shows up in the title, so a headless run can prove the page loads.
window.addEventListener('error', (event) => {
  document.title = 'ERR: ' + (event.message || 'unknown');
});

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const goalTextEl = document.getElementById('goalText');
const statusTextEl = document.getElementById('statusText');
const tabsEl = document.getElementById('tabs');
const toolbarEl = document.getElementById('toolbar');
const primaryBtn = document.getElementById('primaryBtn');
const pauseBtn = document.getElementById('pauseBtn');
const clearBtn = document.getElementById('clearBtn');

const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

const ICONS = {
  woodBlock: '<svg viewBox="0 0 34 22"><rect x="6" y="1" width="22" height="20" rx="2" fill="#b07a3e" stroke="#8a5a26" stroke-width="2"/></svg>',
  woodPlank: '<svg viewBox="0 0 34 22"><rect x="1" y="7" width="32" height="8" rx="2" fill="#b07a3e" stroke="#8a5a26" stroke-width="2"/></svg>',
  metalBlock: '<svg viewBox="0 0 34 22"><rect x="6" y="1" width="22" height="20" rx="2" fill="#9aa5b1" stroke="#6b7683" stroke-width="2"/><circle cx="11" cy="6" r="1.6" fill="#6b7683"/><circle cx="23" cy="6" r="1.6" fill="#6b7683"/><circle cx="11" cy="16" r="1.6" fill="#6b7683"/><circle cx="23" cy="16" r="1.6" fill="#6b7683"/></svg>',
  ball: '<svg viewBox="0 0 34 22"><circle cx="17" cy="11" r="9" fill="#e5534b"/><circle cx="14" cy="8" r="3" fill="#ff8a7a"/></svg>',
  wheel: '<svg viewBox="0 0 34 22"><circle cx="17" cy="11" r="10" fill="#2b2f36"/><circle cx="17" cy="11" r="4" fill="#c8ccd2"/></svg>',
  rope: '<svg viewBox="0 0 34 22"><path d="M2 11 Q 9 4, 17 11 T 32 11" fill="none" stroke="#d8c08a" stroke-width="3"/></svg>',
  eraser: '<svg viewBox="0 0 34 22"><rect x="8" y="5" width="18" height="12" rx="2" fill="#f2c94c" stroke="#8a6d3b" stroke-width="2" transform="rotate(-15 17 11)"/></svg>',
  bomb: '<svg viewBox="0 0 34 22"><circle cx="15" cy="13" r="8" fill="#22252b"/><path d="M20 6 Q 24 2, 26 4" stroke="#8a6d3b" stroke-width="2" fill="none"/><circle cx="26" cy="4" r="2.5" fill="#ffd650"/></svg>',
};

let paused = false;
let ropeDrag = null;

const input = createInput(canvas, world, (x, y) => renderer.toField(x, y));

function primaryLabel() {
  if (world.state.mode === 'vehicle') return world.state.vehicleRunning ? '行驶中…' : '出发';
  if (world.state.mode === 'demolition') return '放炸弹';
  return '测试';
}

function refreshChrome() {
  goalTextEl.textContent = world.goalText();
  primaryBtn.textContent = primaryLabel();
  primaryBtn.classList.toggle('go', world.state.mode === 'vehicle');
  pauseBtn.textContent = paused ? '继续' : '暂停';
  for (const button of tabsEl.children) {
    button.classList.toggle('active', button.dataset.mode === world.state.mode);
  }
  for (const button of toolbarEl.querySelectorAll('.part')) {
    button.classList.toggle('active', button.dataset.tool === input.tool);
    if (button.dataset.tool === 'bomb') {
      button.style.display = world.state.mode === 'demolition' ? '' : 'none';
    }
  }
  const st = world.state;
  let info = `零件 ${st.partsPlaced} · 断开 ${world.engine.brokenCount}`;
  if (st.mode === 'vehicle' && st.vehicleRunning) info += ` · ${Math.max(0, 15 - st.timer).toFixed(0)}s`;
  if (st.mode === 'bridge' && st.testDropped && st.status === 'playing') {
    info += ` · 撑住 ${st.holdTimer.toFixed(1)} / 3s`;
  }
  if (st.mode === 'demolition') info += ` · 炸弹 ${st.bombsLeft} 颗`;
  if (st.status === STATUS_WON) {
    statusTextEl.textContent = '✓ ' + st.message;
    statusTextEl.className = 'win';
  } else if (st.status === STATUS_LOST) {
    statusTextEl.textContent = '✕ ' + st.message;
    statusTextEl.className = 'lose';
  } else {
    statusTextEl.textContent = info;
    statusTextEl.className = '';
  }
  statusEl.textContent = `${world.goalText()} ${statusTextEl.textContent}`;
}

function buildTabs() {
  for (const mode of MODES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.mode = mode.id;
    button.textContent = mode.label;
    button.addEventListener('click', () => {
      world.setMode(mode.id);
      paused = false;
      input.setTool('woodBlock');
      refreshChrome();
    });
    tabsEl.appendChild(button);
  }
}

function buildToolbar() {
  const tools = [...Object.values(PARTS), { id: 'eraser', label: '橡皮擦', key: '7' }, { id: 'bomb', label: '炸弹', key: '8' }];
  for (const tool of tools) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'part' + (tool.id === 'bomb' ? ' danger' : '');
    button.dataset.tool = tool.id;
    button.innerHTML = `${ICONS[tool.id] || ''}<span class="name">${tool.label}</span><span class="key">${tool.key} 键</span>`;
    button.addEventListener('click', () => {
      input.setTool(tool.id);
      refreshChrome();
    });
    toolbarEl.appendChild(button);
  }
}

function runShot(name) {
  stageShot(name, world);
  refreshChrome();
  // Paint now and keep repainting on a timer (render only, the staged
  // frame does not advance): a resize during layout wipes the canvas, and
  // headless screenshot mode does not reliably fire requestAnimationFrame,
  // but virtual time does drive timers, so an interval repaint guarantees
  // the capture sees a painted frame.
  function paint() {
    renderer.resize();
    renderer.draw(world, { ropeDrag: null });
    window.__shotReady = true;
  }
  paint();
  setInterval(paint, 100);
}

function runGame() {
  input.on('tool', () => refreshChrome());
  input.on('placed', () => refreshChrome());
  input.on('ropeDrag', (from, to) => {
    ropeDrag = from && to ? { from, to } : null;
  });
  input.on('primary', () => {
    doPrimary();
  });
  primaryBtn.addEventListener('click', doPrimary);
  pauseBtn.addEventListener('click', () => {
    paused = !paused;
    refreshChrome();
  });
  clearBtn.addEventListener('click', () => {
    world.clearAll();
    refreshChrome();
  });

  function doPrimary() {
    if (world.state.mode === 'demolition') {
      input.setTool('bomb');
      refreshChrome();
      return;
    }
    world.primaryAction();
    refreshChrome();
  }

  let accumulator = 0;
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (!paused) {
      while (accumulator >= STEP) {
        world.step(STEP);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, { ropeDrag });
    refreshChrome();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) paused = true;
  });

  buildTabs();
  buildToolbar();
  refreshChrome();
  requestAnimationFrame(frame);
}

if (shot) {
  buildTabs();
  buildToolbar();
  runShot(shot);
} else {
  runGame();
}
