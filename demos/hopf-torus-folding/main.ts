/**
 * Hopf Torus Folding — switchable curves
 *
 * Rolls a flat parallelogram into a Hopf torus via stereographic projection.
 *
 *   1 2 3   switch between different S² curves
 *   space   pause / play
 *   h       show / hide the controls (the round button in the corner)
 */

import * as THREE from 'three';
import { App } from '@/app/App';
import { HopfTorus, fromSpherical } from '@/math/hopf';
import { RollUpMesh } from '@/math/surfaces/RollUpMesh';
import type { Surface, SurfaceDomain } from '@/math/surfaces/types';
import studioHDR from '@assets/hdri/studio.hdr';

const TWO_PI = 2 * Math.PI;

// --- Curve library ---

type SphericalCurve = (t: number) => { phi: number; theta: number };

const curves: { name: string; fn: SphericalCurve }[] = [
  {
    name: 'Hexagonal (n=3)',
    fn: (t) => {
      const a = 0.276, b = 1.9, n = 3;
      return {
        phi: Math.PI / 2 + a * b * Math.cos(n * t),
        theta: t + a * Math.sin(2 * n * t),
      };
    },
  },
  {
    name: 'Heptagonal A (n=7)',
    fn: (t) => {
      const a = 0.1179, b = 3.89, n = 7;
      return {
        phi: Math.PI / 2 + a * b * Math.cos(n * t),
        theta: t + a * Math.sin(2 * n * t),
      };
    },
  },
  {
    name: 'Hendecagonal (n=11)',
    fn: (t) => {
      const a = 0.07, b = 5.705, n = 11;
      return {
        phi: Math.PI / 2 + a * b * Math.cos(n * t),
        theta: t + a * Math.sin(2 * n * t),
      };
    },
  },
];

// --- Build surface from curve index ---

function buildSurface(index: number): { surface: Surface; name: string } {
  const { name, fn } = curves[index];
  const hopf = new HopfTorus({ curve: fromSpherical(fn) });

  const e1 = new THREE.Vector2(hopf.fiberPeriod, 0);
  const e2 = hopf.edgeGenerator;

  console.log(`[${name}] lattice tau:`, hopf.lattice.tau());
  console.log(`[${name}] e1:`, e1, 'e2:', e2);

  const surface: Surface = {
    evaluate(u: number, v: number): THREE.Vector3 {
      const pt = new THREE.Vector2(
        u * e1.x + v * e2.x,
        u * e1.y + v * e2.y,
      );
      return hopf.isometricImage(pt);
    },
    getDomain(): SurfaceDomain {
      return { uMin: -0.5, uMax: 0.5, vMin: -0.5, vMax: 0.5 };
    },
  };

  return { surface, name };
}

// --- Scene ---

const app = new App({ antialias: true, debug: false });
app.camera.fov = 20;
app.camera.updateProjectionMatrix();
app.backgrounds.loadHDR(studioHDR, {
  asEnvironment: true,
  asBackground: false,
  intensity: 1.5,
});
app.backgrounds.setColor(0xf0f0f0);

app.camera.position.set(8, 14, 24);
app.controls.target.set(0, 0, 0);
app.controls.update();

// --- UI ---

// A small round toggle in the corner; the panel opens above it. Starts closed
// so the picture is unobstructed — the keyboard shortcuts work either way.
const dock = document.createElement('div');
dock.style.cssText = [
  'position:fixed', 'left:16px', 'bottom:16px', 'z-index:10',
  'display:flex', 'flex-direction:column', 'align-items:flex-start', 'gap:8px',
  'font:12px/1.5 ui-monospace, monospace', 'color:#2c2c2c',
].join(';');
document.body.appendChild(dock);

const card = 'background:rgba(255,255,255,0.82);backdrop-filter:blur(6px);border:1px solid rgba(0,0,0,0.12)';

const panel = document.createElement('div');
panel.style.cssText = `display:none;flex-direction:column;gap:8px;padding:12px 14px;border-radius:8px;${card}`;
dock.appendChild(panel);

const toggle = document.createElement('button');
toggle.style.cssText = [
  'width:30px', 'height:30px', 'padding:0', 'border-radius:50%', card,
  'font:15px/1 ui-monospace, monospace', 'color:inherit', 'cursor:pointer',
].join(';');
dock.appendChild(toggle);

let panelOpen = false;
function setPanelOpen(open: boolean): void {
  panelOpen = open;
  panel.style.display = open ? 'flex' : 'none';
  toggle.textContent = open ? '×' : '☰';
  toggle.title = open ? 'hide controls (h)' : 'show controls (h)';
}
toggle.onclick = () => setPanelOpen(!panelOpen);
setPanelOpen(false);

function button(parent: HTMLElement, label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = label;
  b.style.cssText = [
    'padding:4px 9px', 'font:inherit', 'cursor:pointer',
    'background:#fff', 'color:inherit',
    'border:1px solid rgba(0,0,0,0.2)', 'border-radius:5px',
  ].join(';');
  b.onclick = onClick;
  parent.appendChild(b);
  return b;
}

// One button per curve; the current one is highlighted.
const curveRow = document.createElement('div');
curveRow.style.cssText = 'display:flex;flex-direction:column;gap:4px;align-items:stretch';
panel.appendChild(curveRow);
const curveButtons = curves.map(({ name }, i) => button(curveRow, `${i + 1}  ${name}`, () => switchCurve(i)));
curveButtons.forEach((b) => (b.style.textAlign = 'left'));

function updateLabel(_name: string) {
  curveButtons.forEach((b, i) => {
    const active = i === currentIndex;
    b.style.background = active ? '#2c2c2c' : '#fff';
    b.style.color = active ? '#fff' : 'inherit';
  });
}

const row = document.createElement('div');
row.style.cssText = 'display:flex;gap:6px;align-items:center';
panel.appendChild(row);

let playing = true;
const playButton = button(row, 'pause', () => togglePlay());
function togglePlay(): void {
  playing = !playing;
  playButton.textContent = playing ? 'pause' : 'play';
}

const speedLabel = document.createElement('span');
speedLabel.textContent = 'speed';
speedLabel.style.marginLeft = '6px';
row.appendChild(speedLabel);
const speedSlider = document.createElement('input');
speedSlider.type = 'range';
speedSlider.min = '0';
speedSlider.max = '3';
speedSlider.step = '0.05';
speedSlider.value = '1';
speedSlider.style.width = '90px';
row.appendChild(speedSlider);

// --- Active mesh ---

let currentIndex = 0;
let mesh: RollUpMesh;

function switchCurve(index: number) {
  if (index === currentIndex && mesh) return;
  currentIndex = index;

  if (mesh) {
    app.scene.remove(mesh);
    mesh.dispose();
  }

  const { surface, name } = buildSurface(index);
  mesh = new RollUpMesh(surface, {
    squareDomain: false,
    uSegments: 256,
    vSegments: 256,
  });
  app.scene.add(mesh);
  updateLabel(name);
}

switchCurve(2);

// --- Keyboard ---

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  const num = parseInt(e.key);
  if (num >= 1 && num <= curves.length) {
    switchCurve(num - 1);
  } else if (e.key === ' ') {
    e.preventDefault();
    togglePlay();
  } else if (e.key === 'h' || e.key === 'H') {
    setPanelOpen(!panelOpen);
  }
});

// --- Animation ---

const FOLD_UP = 5;
const HOLD = 5;
const FOLD_DOWN = 5;
const PERIOD = FOLD_UP + HOLD + FOLD_DOWN;
const CAM_DIST = 40;
const CAM_HEIGHT = 16;

// The animation keeps its own clock so it can be paused and sped up.
let elapsed = 0;

app.addAnimateCallback((_, delta) => {
  if (playing) elapsed += delta * Number(speedSlider.value);
  const phase = elapsed % PERIOD;
  let tau: number;
  if (phase < FOLD_UP) {
    tau = 0.5 - 0.5 * Math.cos(Math.PI * phase / FOLD_UP);
  } else if (phase < FOLD_UP + HOLD) {
    tau = 1.0;
  } else {
    const t = (phase - FOLD_UP - HOLD) / FOLD_DOWN;
    tau = 0.5 + 0.5 * Math.cos(Math.PI * t);
  }
  mesh.setTau(tau);

  // Tilt mesh 90° around X as it folds up
  mesh.rotation.x = tau * (-Math.PI / 2);

  const angle = TWO_PI * (elapsed % PERIOD) / PERIOD;
  app.camera.position.set(
    CAM_DIST * Math.cos(angle),
    CAM_HEIGHT,
    CAM_DIST * Math.sin(angle),
  );
  app.controls.target.set(0, 0, 0);
  app.controls.update();
});

app.start();
