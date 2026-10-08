/**
 * Hopf Wander — bumpy curves on S², their Hopf tori, and the flat lattice
 *
 * A closed curve wanders over the base sphere, changing shape as it goes — a
 * few broad lobes at times, a dozen fine ones at others — and its preimage
 * under the Hopf fibration follows it in ℝ³. Beside the sphere is the torus's
 * fundamental parallelogram: every Hopf torus is intrinsically flat, with
 * lattice
 *
 *     ω₁ = (2π, 0)      the fiber
 *     ω₂ = (−H, L/2)    half the curve's length L, sheared by the holonomy H
 *
 * where H is half the area the curve encloses (mod 2π). Longer curves give
 * taller parallelograms; enclosing more area leans them over.
 *
 * The three views share one colouring. Hue runs along the curve, so a band of
 * colour on the sphere is the preimage band of the same colour on the torus
 * and the same horizontal strip of the parallelogram; the checks alternate
 * around the fibers. The torus is parameterized isometrically by the
 * parallelogram (see `FlatHopfTorus`), so the checks on it are exactly the
 * flat ones, bent conformally by stereographic projection.
 *
 *   space   pause / play
 *   n       jump to a new stretch of curves
 *   h       show / hide the controls (the round button in the corner)
 */

import * as THREE from 'three';
import { App } from '@/app/App';
import { HopfChart } from '@/math/hopf/HopfChart';
import { FlatHopfTorus } from '@/math/hopf/FlatHopfTorus';
import { LiveSurfaceMesh } from '@/math/surfaces/LiveSurfaceMesh';
import type { Surface } from '@/math/surfaces/types';
import studioHDR from '@assets/hdri/studio.hdr';
import { WanderingCurve } from './curves';

// --- Layout -----------------------------------------------------------------

const BASE_POS = new THREE.Vector3(5.6, 1.75, 0);
const BASE_RADIUS = 1.5;
const DOMAIN_POS = new THREE.Vector3(5.6, -2.1, 0);
/** World units per unit of the flat plane. */
const DOMAIN_SCALE = 0.45;

/** Checks around the fiber, and colour bands along the curve. */
const FIBER_CELLS = 8;
const CURVE_CELLS = 12;

// --- Scene ------------------------------------------------------------------

const app = new App({ antialias: true, debug: false });
app.camera.fov = 32;
app.camera.position.set(2.6, 2, 13.5);
app.camera.updateProjectionMatrix();
app.controls.target.set(2.6, 0, 0);
app.controls.update();

app.backgrounds.loadHDR(studioHDR, { asEnvironment: true, asBackground: false, intensity: 1.4 });
app.backgrounds.setColor(0xf2f2f0);

// --- Model ------------------------------------------------------------------

// Turn the window so the fiber at infinity sits over (0, 0, −1), the far side
// of the base sphere from the camera. The curves stay well clear of it, so the
// cutoff is only a safeguard.
const chart = new HopfChart({ cutoffRadius: 60 });
chart.rotate(new THREE.Vector3(1, 0, 0), Math.PI);

const curve = new WanderingCurve();
const torus = new FlatHopfTorus({ samples: 1024 });

let time = 0;
function setTime(t: number): void {
  time = t;
  curve.setTime(t);
  torus.update(curve.evaluate);
}
setTime(0);

// --- Shared texture ---------------------------------------------------------

/** Colour along the curve, v ∈ [0, 1]. Shared by the texture and the base curve. */
const hueAt = (v: number) => (v * 360 + 200) % 360;

/**
 * Checks in lattice coordinates (u, v): hue varies continuously in v, and
 * lightness alternates across FIBER_CELLS × CURVE_CELLS cells. Both counts are
 * even, so the pattern tiles the plane — it is a texture on the torus, not
 * just on the parallelogram.
 */
function makeLatticeTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cellW = size / FIBER_CELLS;

  for (let y = 0; y < size; y++) {
    // Textures are flipped: canvas row 0 is v = 1.
    const v = 1 - (y + 0.5) / size;
    const row = Math.floor(v * CURVE_CELLS);
    for (let i = 0; i < FIBER_CELLS; i++) {
      const light = (i + row) % 2 ? 62 : 44;
      ctx.fillStyle = `hsl(${hueAt(v)}, 70%, ${light}%)`;
      ctx.fillRect(i * cellW, y, cellW, 1);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const latticeTexture = makeLatticeTexture();

// --- Torus ------------------------------------------------------------------

const q = [0, 0, 0, 0];
const torusPoint = new THREE.Vector3();

// Lattice coordinates in, ℝ³ out. The mesh reads each point before asking for
// the next, so one scratch vector serves every evaluation.
const torusSurface: Surface = {
  evaluate(u, v) {
    torus.lift(u, v, q);
    return chart.imageOf(q[0], q[1], q[2], q[3], torusPoint);
  },
  getDomain: () => ({ uMin: 0, uMax: 1, vMin: 0, vMax: 1 }),
};

const torusMesh = new LiveSurfaceMesh(torusSurface, {
  uSegments: 160,
  vSegments: 360,
  wrapU: true,
  wrapV: true,
  material: new THREE.MeshPhysicalMaterial({
    map: latticeTexture,
    roughness: 0.35,
    clearcoat: 0.5,
    clearcoatRoughness: 0.15,
    side: THREE.DoubleSide,
  }),
});
// Tip the torus towards the camera; untipped it is seen nearly edge-on.
torusMesh.rotation.x = 0.9;
torusMesh.scale.setScalar(1.25);
app.scene.add(torusMesh);

// --- Base sphere and curve --------------------------------------------------

const baseGroup = new THREE.Group();
baseGroup.position.copy(BASE_POS);
app.scene.add(baseGroup);

const baseSphere = new THREE.Mesh(
  new THREE.SphereGeometry(BASE_RADIUS, 64, 48),
  new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transmission: 0.9,
    ior: 1.1,
    thickness: 0.3,
    roughness: 0.12,
    clearcoat: 1,
  }),
);
baseGroup.add(baseSphere);

const CURVE_SEGMENTS = 400;
const CURVE_RADIAL = 8;
const curveMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 });
let curveMesh: THREE.Mesh | null = null;

// Vertex colours depend only on the position along the tube, which never
// changes, so they are computed once and reused by every rebuild.
const curveColors = (() => {
  const colors = new Float32Array((CURVE_SEGMENTS + 1) * (CURVE_RADIAL + 1) * 3);
  const c = new THREE.Color();
  for (let i = 0; i <= CURVE_SEGMENTS; i++) {
    c.setStyle(`hsl(${hueAt(i / CURVE_SEGMENTS)}, 70%, 50%)`);
    for (let j = 0; j <= CURVE_RADIAL; j++) c.toArray(colors, 3 * (i * (CURVE_RADIAL + 1) + j));
  }
  return new THREE.BufferAttribute(colors, 3);
})();

const curvePoints = Array.from({ length: CURVE_SEGMENTS }, () => new THREE.Vector3());
const curvePath = new THREE.CatmullRomCurve3(curvePoints, true);
curvePath.arcLengthDivisions = 2000;

function rebuildBaseCurve(): void {
  // Equal steps in s are not equal arc length, but the tube is sampled with
  // getPointAt, which is — so position along the tube is v, as on the torus.
  for (let i = 0; i < CURVE_SEGMENTS; i++) {
    curve.evaluate(i / CURVE_SEGMENTS, curvePoints[i]).multiplyScalar(BASE_RADIUS * 1.01);
  }
  curvePath.updateArcLengths();

  const geometry = new THREE.TubeGeometry(curvePath, CURVE_SEGMENTS, 0.03, CURVE_RADIAL, true);
  geometry.setAttribute('color', curveColors);
  if (curveMesh) {
    curveMesh.geometry.dispose();
    curveMesh.geometry = geometry;
  } else {
    curveMesh = new THREE.Mesh(geometry, curveMaterial);
    baseGroup.add(curveMesh);
  }
}

// --- Fundamental parallelogram ----------------------------------------------

const domainGroup = new THREE.Group();
domainGroup.position.copy(DOMAIN_POS);
app.scene.add(domainGroup);

// Corners in lattice coordinates, counter-clockwise.
const CORNERS: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];

const domainGeometry = new THREE.BufferGeometry();
domainGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
domainGeometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(CORNERS.flat()), 2));
domainGeometry.setIndex([0, 1, 2, 0, 2, 3]);
domainGroup.add(new THREE.Mesh(
  domainGeometry,
  new THREE.MeshBasicMaterial({ map: latticeTexture, side: THREE.DoubleSide }),
));

const outlineGeometry = new THREE.BufferGeometry();
outlineGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
domainGroup.add(new THREE.LineLoop(outlineGeometry, new THREE.LineBasicMaterial({ color: 0x222222 })));

const flat = new THREE.Vector2();
function updateDomain(): void {
  // Centre the parallelogram on its own centroid so it stays put as it shears.
  const centre = torus.flatPoint(0.5, 0.5);
  const fill = domainGeometry.attributes.position as THREE.BufferAttribute;
  const line = outlineGeometry.attributes.position as THREE.BufferAttribute;
  CORNERS.forEach(([u, v], i) => {
    torus.flatPoint(u, v, flat).sub(centre).multiplyScalar(DOMAIN_SCALE);
    fill.setXYZ(i, flat.x, flat.y, 0);
    line.setXYZ(i, flat.x, flat.y, 0.002);
  });
  fill.needsUpdate = true;
  line.needsUpdate = true;
  domainGeometry.computeBoundingSphere();
  outlineGeometry.computeBoundingSphere();
}

// --- UI ---------------------------------------------------------------------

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

const readout = document.createElement('div');
readout.style.cssText = 'font-variant-numeric:tabular-nums;white-space:pre';
panel.appendChild(readout);

const row = document.createElement('div');
row.style.cssText = 'display:flex;gap:6px;align-items:center';
panel.appendChild(row);

function button(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = label;
  b.style.cssText = [
    'padding:4px 9px', 'font:inherit', 'cursor:pointer',
    'background:#fff', 'color:inherit',
    'border:1px solid rgba(0,0,0,0.2)', 'border-radius:5px',
  ].join(';');
  b.onclick = onClick;
  row.appendChild(b);
  return b;
}

let playing = true;
const playButton = button('pause', () => togglePlay());
function togglePlay(): void {
  playing = !playing;
  playButton.textContent = playing ? 'pause' : 'play';
}

const jump = () => setTime(time + 200 + Math.random() * 2000);
button('new curves', jump);

const speedLabel = document.createElement('span');
speedLabel.textContent = 'speed';
speedLabel.style.marginLeft = '6px';
row.appendChild(speedLabel);
const speedSlider = document.createElement('input');
speedSlider.type = 'range';
speedSlider.min = '0';
speedSlider.max = '8';
speedSlider.step = '0.05';
speedSlider.value = '3';
speedSlider.style.width = '90px';
row.appendChild(speedSlider);

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.key === ' ') { e.preventDefault(); togglePlay(); }
  else if (e.key === 'n' || e.key === 'N') jump();
  else if (e.key === 'h' || e.key === 'H') setPanelOpen(!panelOpen);
});

function updateReadout(): void {
  const { tau } = torus;
  const { state } = curve;
  readout.textContent = [
    `bumps ≈ ${state.frequency.toFixed(1)}`,
    `L = ${torus.length.toFixed(3)}    H = ${torus.holonomy.toFixed(3)}`,
    `τ = ω₂/ω₁ = ${tau.re.toFixed(3)} + ${tau.im.toFixed(3)} i`,
  ].join('\n');
}

// --- Animation --------------------------------------------------------------

/** Curve-family time per second at speed 1. */
const RATE = 1.2;
let shownTime = NaN;

app.addAnimateCallback((_, delta) => {
  if (playing) setTime(time + delta * RATE * Number(speedSlider.value));
  if (time === shownTime) return;
  shownTime = time;

  torusMesh.refresh();
  rebuildBaseCurve();
  updateDomain();
  updateReadout();
});

app.start();
