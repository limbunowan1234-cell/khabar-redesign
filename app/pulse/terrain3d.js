// 3D hills view for Pulse.
//
// Adapted from terrain-3d.js in Darjeeling Pulse
// (https://github.com/shiwathr/darjeeling-pulse), used under its MIT licence:
//
//   MIT License
//
//   Copyright (c) 2026 Darjeeling Pulse Contributors
//
//   Permission is hereby granted, free of charge, to any person obtaining a copy
//   of this software and associated documentation files (the "Software"), to deal
//   in the Software without restriction, including without limitation the rights
//   to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
//   copies of the Software, and to permit persons to whom the Software is
//   furnished to do so, subject to the following conditions:
//
//   The above copyright notice and this permission notice shall be included in all
//   copies or substantial portions of the Software.
//
//   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
//   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
//   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
//   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
//   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
//   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
//   SOFTWARE.
//
// Changes for Pulse: it is an ES module that draws into the element it is
// given (not a fixed #welcome-3d-host) and can be torn down; junctions with
// no recent report are grey ("none"); tapping a junction calls onPick.
// Statuses use Darjeeling Pulse's names: smooth, slow, jam, blocked.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const STATUS_HEX = {
  none: 0x9aa7a0,
  smooth: 0x34d399,
  slow: 0xf59e0b,
  jam: 0xf97316,
  blocked: 0xef4444
};

const BOUNDS = {
  minLat: 26.69,
  maxLat: 27.10,
  minLng: 88.12,
  maxLng: 88.44
};

const WORLD_W = 36;
const WORLD_D = 40;
const MAX_H = 8.4;

let scene = null;
let camera = null;
let renderer = null;
let controls = null;
let roadsGroup = null;
let pinsGroup = null;
let fogGroup = null;
let radarRing = null;
let initialized = false;
let animId = null;
let paused = false;
let hostEl = null;
let pickHandler = null;
let ro = null;

function geoToWorld(lat, lng) {
  const x = ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng) - 0.5) * WORLD_W;
  const z = (0.5 - (lat - BOUNDS.minLat) / (BOUNDS.maxLat - BOUNDS.minLat)) * WORLD_D;
  return { x, z };
}

function sampleElevationMeters(lat, lng, nodes) {
  let num = 0;
  let den = 0;
  for (const n of nodes) {
    if (!n || typeof n.lat !== 'number' || typeof n.lng !== 'number') continue;
    const elev = Number(n.elevation) || 1600;
    const dLat = lat - n.lat;
    const dLng = lng - n.lng;
    const dist2 = dLat * dLat + dLng * dLng + 0.0002;
    const w = 1 / (dist2 * dist2);
    num += elev * w;
    den += w;
  }
  const base = den > 0 ? num / den : 1200;
  // Layered Himalayan ridge & ravine micro-relief
  const r1 = Math.sin(lat * 44) * Math.cos(lng * 39) * 160;
  const r2 = Math.sin(lat * 95 + lng * 64) * 70;
  const r3 = Math.cos(lat * 160 - lng * 120) * 28;
  return Math.max(70, Math.min(2750, base + r1 + r2 + r3));
}

function elevToY(meters) {
  return ((meters - 70) / 2680) * MAX_H;
}

function getWorstStatus(a, b) {
  const rank = { none: 0, smooth: 1, slow: 2, jam: 3, blocked: 4 };
  const sa = a?.status || 'none';
  const sb = b?.status || 'none';
  return (rank[sa] || 0) >= (rank[sb] || 0) ? sa : sb;
}

function buildTerrainMesh(nodes) {
  const geom = new THREE.PlaneGeometry(WORLD_W * 1.45, WORLD_D * 1.45, 96, 96);
  geom.rotateX(-Math.PI / 2);

  const pos = geom.attributes.position;
  const colors = [];

  // Clean, uncluttered atmospheric palette: deep slate valley -> soft forest moss -> cool slate ridge
  const cValley = new THREE.Color(0x0d171b);
  const cMossDark = new THREE.Color(0x182a20);
  const cMoss = new THREE.Color(0x2d4d31);
  const cRidge = new THREE.Color(0x3a4643);
  const cPeak = new THREE.Color(0x4c5856);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const lng = BOUNDS.minLng + (x / WORLD_W + 0.5) * (BOUNDS.maxLng - BOUNDS.minLng);
    const lat = BOUNDS.minLat + (0.5 - z / WORLD_D) * (BOUNDS.maxLat - BOUNDS.minLat);

    // Smooth radial fade so edges dissolve seamlessly into the misty horizon
    const rx = x / (WORLD_W * 0.72);
    const rz = z / (WORLD_D * 0.72);
    const edgeDist = Math.sqrt(rx * rx + rz * rz);
    const fade = Math.max(0, 1 - Math.max(0, edgeDist - 0.6) / 0.52);

    const meters = sampleElevationMeters(lat, lng, nodes);
    const y = elevToY(meters) * (0.18 + 0.82 * fade);
    pos.setY(i, y);

    const t = Math.max(0, Math.min(1, (meters - 120) / 2300));
    if (edgeDist > 0.88) {
      tmp.copy(cValley);
    } else if (t < 0.28) {
      tmp.lerpColors(cValley, cMossDark, t / 0.28);
    } else if (t < 0.62) {
      tmp.lerpColors(cMossDark, cMoss, (t - 0.28) / 0.34);
    } else if (t < 0.85) {
      tmp.lerpColors(cMoss, cRidge, (t - 0.62) / 0.23);
    } else {
      tmp.lerpColors(cRidge, cPeak, (t - 0.85) / 0.15);
    }
    tmp.lerp(cValley, (1 - fade) * 0.92);
    colors.push(tmp.r, tmp.g, tmp.b);
  }

  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();

  scene.add(new THREE.Mesh(
    geom,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02
    })
  ));
}

function buildRadarMarker(nodes) {
  const rx = 2.2;
  const rz = -2.0;
  const lng = BOUNDS.minLng + (rx / WORLD_W + 0.5) * (BOUNDS.maxLng - BOUNDS.minLng);
  const lat = BOUNDS.minLat + (0.5 - rz / WORLD_D) * (BOUNDS.maxLat - BOUNDS.minLat);
  const y = elevToY(sampleElevationMeters(lat, lng, nodes)) + 1.1;

  const group = new THREE.Group();
  group.position.set(rx, y, rz);

  // Dashed concentric radar ring matching reference
  const ringPts = [];
  const R = 2.5;
  const segs = 72;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R));
  }
  const ringGeom = new THREE.BufferGeometry().setFromPoints(ringPts);
  const ringMat = new THREE.LineDashedMaterial({
    color: 0xe6efe9,
    dashSize: 0.34,
    gapSize: 0.24,
    transparent: true,
    opacity: 0.78
  });
  radarRing = new THREE.Line(ringGeom, ringMat);
  radarRing.computeLineDistances();
  group.add(radarRing);

  // Outer translucent smoked-glass disc
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.15, 0.14, 36),
    new THREE.MeshStandardMaterial({
      color: 0x7b8d82,
      transparent: true,
      opacity: 0.52,
      roughness: 0.25,
      metalness: 0.15
    })
  );
  group.add(disc);

  // Crisp white navigation arrow chevron
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, 0.48);
  arrowShape.lineTo(0.36, -0.32);
  arrowShape.lineTo(0, -0.14);
  arrowShape.lineTo(-0.36, -0.32);
  arrowShape.closePath();

  const arrowGeom = new THREE.ExtrudeGeometry(arrowShape, { depth: 0.08, bevelEnabled: false });
  arrowGeom.rotateX(-Math.PI / 2);
  const arrow = new THREE.Mesh(
    arrowGeom,
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  arrow.position.y = 0.09;
  group.add(arrow);

  scene.add(group);
}

function createStoneTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#4e524e';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 16;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 20;
    const cols = 6;
    const colW = 256 / cols;
    for (let c = -1; c <= cols; c++) {
      const shade = 72 + Math.floor(Math.sin(r * 13.7 + c * 7.3) * 16 + Math.cos(r * 5.1 + c * 11.9) * 10);
      const warm = 6 + (Math.abs(Math.floor(Math.sin(r * 9 + c * 4) * 8)));
      ctx.fillStyle = `rgb(${shade + warm}, ${shade + 2}, ${shade - 4})`;
      ctx.fillRect(c * colW + offset + 1.5, r * rowH + 1.5, colW - 3, rowH - 3);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createClockFaceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Luminous warm dusk clock dial matching photo
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 118);
  grad.addColorStop(0, '#fff3b8');
  grad.addColorStop(0.75, '#f4c762');
  grad.addColorStop(1, '#b87f24');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 116, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1f1b16';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Roman numerals & ticks
  const nums = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  ctx.fillStyle = '#1c1813';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.fillText(nums[i], 128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86);
  }

  // Real IST time hands (Darjeeling local time)
  const now = new Date();
  const ist = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const hrs = ist.getHours() % 12;
  const mins = ist.getMinutes();

  const hAngle = ((hrs + mins / 60) / 12) * Math.PI * 2 - Math.PI / 2;
  const mAngle = (mins / 60) * Math.PI * 2 - Math.PI / 2;

  ctx.lineCap = 'round';
  ctx.strokeStyle = '#181410';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 + Math.cos(hAngle) * 52, 128 + Math.sin(hAngle) * 52);
  ctx.stroke();

  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 + Math.cos(mAngle) * 76, 128 + Math.sin(mAngle) * 76);
  ctx.stroke();

  ctx.fillStyle = '#181410';
  ctx.beginPath();
  ctx.arc(128, 128, 8, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCapitalClockTower(nodes) {
  const tx = 7.4;
  const tz = -13.0;
  const lng = BOUNDS.minLng + (tx / WORLD_W + 0.5) * (BOUNDS.maxLng - BOUNDS.minLng);
  const lat = BOUNDS.minLat + (0.5 - tz / WORLD_D) * (BOUNDS.maxLat - BOUNDS.minLat);
  const groundY = elevToY(sampleElevationMeters(lat, lng, nodes));

  const tower = new THREE.Group();
  tower.position.set(tx, groundY - 0.15, tz);
  tower.scale.setScalar(0.78);
  tower.rotation.y = Math.PI * 0.18;

  const stoneTex = createStoneTexture();
  const clockTex = createClockFaceTexture();

  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    roughness: 0.9,
    metalness: 0.05
  });
  const trimStoneMat = new THREE.MeshStandardMaterial({
    color: 0x6f736e,
    roughness: 0.85,
    metalness: 0.05
  });
  const redRoofMat = new THREE.MeshStandardMaterial({
    color: 0x9b3123,
    roughness: 0.55,
    metalness: 0.18,
    emissive: 0x3b1008,
    emissiveIntensity: 0.35
  });
  const darkRoofMat = new THREE.MeshStandardMaterial({
    color: 0x2f3538,
    roughness: 0.72,
    metalness: 0.25
  });
  const warmWindowMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  const clockFaceMat = new THREE.MeshBasicMaterial({ map: clockTex });

  // Flared stone base
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.9, 2.0), stoneMat);
  plinth.position.y = 0.45;
  tower.add(plinth);

  // Main tall weathered stone shaft
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.62, 4.3, 1.62), stoneMat);
  shaft.position.y = 3.05;
  tower.add(shaft);

  // Twin Gothic warm-glowing lancet windows on front & back base
  [-0.3, 0.3].forEach((ox) => {
    const winFront = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.06), warmWindowMat);
    winFront.position.set(ox, 1.25, 0.83);
    tower.add(winFront);
    const winCap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 4), warmWindowMat);
    winCap.position.set(ox, 1.72, 0.83);
    winCap.rotation.y = Math.PI / 4;
    tower.add(winCap);
  });

  // Narrow slit windows midway up shaft
  [-0.22, 0.22].forEach((ox) => {
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.36, 0.05), darkRoofMat);
    slit.position.set(ox, 2.55, 0.82);
    tower.add(slit);
  });

  // Projecting corbeled stone cornice / balcony
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.28, 2.14), trimStoneMat);
  cornice.position.y = 5.32;
  tower.add(cornice);

  const parapet = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.16, 2.26), stoneMat);
  parapet.position.y = 5.52;
  tower.add(parapet);

  // Sculpted corbel brackets under balcony
  for (let side = 0; side < 4; side++) {
    const brGroup = new THREE.Group();
    brGroup.rotation.y = (side * Math.PI) / 2;
    [-0.65, -0.22, 0.22, 0.65].forEach((ox) => {
      const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.26), trimStoneMat);
      corbel.position.set(ox, 5.06, 0.88);
      brGroup.add(corbel);
    });
    tower.add(brGroup);
  }

  // 4 corner spire pinnacles
  const corners = [
    [-0.96, -0.96],
    [0.96, -0.96],
    [-0.96, 0.96],
    [0.96, 0.96]
  ];
  corners.forEach(([cx, cz]) => {
    const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.24), trimStoneMat);
    pBase.position.set(cx, 5.8, cz);
    tower.add(pBase);
    const pSpire = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.56, 4), darkRoofMat);
    pSpire.position.set(cx, 6.28, cz);
    pSpire.rotation.y = Math.PI / 4;
    tower.add(pSpire);
  });

  // Upper clock chamber
  const chamber = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.05, 1.56), stoneMat);
  chamber.position.y = 6.08;
  tower.add(chamber);

  // 4 gabled clock dormers with glowing Roman-numeral faces
  for (let side = 0; side < 4; side++) {
    const faceGroup = new THREE.Group();
    faceGroup.rotation.y = (side * Math.PI) / 2;

    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.46, 32), clockFaceMat);
    dial.position.set(0, 6.12, 0.82);
    faceGroup.add(dial);

    // Gabled pediment roof above each clock face
    const gable = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.48, 4), redRoofMat);
    gable.position.set(0, 6.72, 0.72);
    gable.rotation.y = Math.PI / 4;
    gable.scale.set(1.05, 1, 0.55);
    faceGroup.add(gable);

    tower.add(faceGroup);
  }

  // Steep heritage red-tin pyramidal roof
  const mainRoof = new THREE.Mesh(new THREE.ConeGeometry(1.22, 1.45, 4), redRoofMat);
  mainRoof.position.y = 7.28;
  mainRoof.rotation.y = Math.PI / 4;
  tower.add(mainRoof);

  // Ornate top cresting gallery box
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.68), trimStoneMat);
  crest.position.y = 7.62;
  tower.add(crest);

  // Tall central flagpole mast
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.055, 2.35, 8),
    new THREE.MeshStandardMaterial({ color: 0xc2b8a8, metalness: 0.4, roughness: 0.45 })
  );
  mast.position.y = 8.85;
  tower.add(mast);

  // Adjacent Capital Hall stone wing + pitched dark corrugated roof & glowing windows
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 1.85), stoneMat);
  wing.position.set(-2.2, 0.95, 0.1);
  tower.add(wing);

  const wingRoofRed = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.14, 1.2), redRoofMat);
  wingRoofRed.position.set(-2.2, 2.02, 0.58);
  wingRoofRed.rotation.x = 0.42;
  tower.add(wingRoofRed);

  const wingRoofDark = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.14, 1.3), darkRoofMat);
  wingRoofDark.position.set(-2.2, 2.38, -0.35);
  wingRoofDark.rotation.x = -0.36;
  tower.add(wingRoofDark);

  // Glowing mullioned window strip on Capital Hall wing
  [-2.75, -2.2, -1.65].forEach((wx) => {
    const ww = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.92, 0.06), warmWindowMat);
    ww.position.set(wx, 1.05, 1.04);
    tower.add(ww);
  });

  // Crenellated battlement terrace wall in front
  const terraceWall = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.46, 0.24), stoneMat);
  terraceWall.position.set(-1.1, 0.23, 1.48);
  tower.add(terraceWall);
  for (let i = 0; i < 6; i++) {
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.26), trimStoneMat);
    merlon.position.set(-2.7 + i * 0.64, 0.58, 1.48);
    tower.add(merlon);
  }

  // Signature warm amber dusk uplights bathing the stone shaft
  const uplightLeft = new THREE.PointLight(0xffa43b, 9, 10, 1.6);
  uplightLeft.position.set(-0.75, 2.2, 1.65);
  tower.add(uplightLeft);

  const uplightRight = new THREE.PointLight(0xffb44c, 6.5, 9, 1.6);
  uplightRight.position.set(1.15, 5.2, 1.45);
  tower.add(uplightRight);

  const clockGlow = new THREE.PointLight(0xffcc66, 7.5, 8, 1.8);
  clockGlow.position.set(0, 6.4, 0.2);
  tower.add(clockGlow);

  scene.add(tower);
}

function buildPeacePagoda(nodes) {
  // Positioned cleanly on the west Jalapahar ridge so it never overlaps the Clock Tower
  const px = -6.2;
  const pz = -9.5;
  const lng = BOUNDS.minLng + (px / WORLD_W + 0.5) * (BOUNDS.maxLng - BOUNDS.minLng);
  const lat = BOUNDS.minLat + (0.5 - pz / WORLD_D) * (BOUNDS.maxLat - BOUNDS.minLat);
  const groundY = elevToY(sampleElevationMeters(lat, lng, nodes));

  const pagoda = new THREE.Group();
  pagoda.position.set(px, groundY - 0.1, pz);
  pagoda.scale.setScalar(0.62);
  pagoda.rotation.y = Math.PI * 0.1;

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xeef2f0,
    roughness: 0.72,
    metalness: 0.04
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xdce3e0,
    roughness: 0.8
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0x4b3526,
    roughness: 0.6,
    metalness: 0.35
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf4c34f,
    roughness: 0.28,
    metalness: 0.72,
    emissive: 0x7c5008,
    emissiveIntensity: 0.45
  });
  const lionMat = new THREE.MeshStandardMaterial({
    color: 0xd7ccb1,
    roughness: 0.75,
    metalness: 0.05
  });
  const pineMat = new THREE.MeshStandardMaterial({
    color: 0x1e3824,
    roughness: 0.92
  });

  // Lower wide rectangular terrace wall
  const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.7, 4.8), whiteMat);
  lowerWall.position.y = 0.35;
  pagoda.add(lowerWall);

  // Lower balustrade rim
  const lowerRim = new THREE.Mesh(new THREE.BoxGeometry(5.85, 0.16, 5.05), railMat);
  lowerRim.position.y = 0.78;
  pagoda.add(lowerRim);

  // Tier 1 circular platform
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.95, 0.85, 36), whiteMat);
  tier1.position.y = 1.12;
  pagoda.add(tier1);

  const rail1 = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.09, 8, 36), railMat);
  rail1.rotation.x = Math.PI / 2;
  rail1.position.y = 1.62;
  pagoda.add(rail1);

  // Tier 2 circular platform
  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.2, 0.75, 36), whiteMat);
  tier2.position.y = 1.92;
  pagoda.add(tier2);

  const rail2 = new THREE.Mesh(new THREE.TorusGeometry(2.02, 0.08, 8, 36), railMat);
  rail2.rotation.x = Math.PI / 2;
  rail2.position.y = 2.38;
  pagoda.add(rail2);

  // Symmetrical front ceremonial staircase
  const stairs = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.25, 2.5), railMat);
  stairs.position.set(0, 1.35, 2.15);
  stairs.rotation.x = 0.48;
  pagoda.add(stairs);

  // Twin guardian lions flanking the stairs
  [-0.78, 0.78].forEach((lx) => {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.36), railMat);
    ped.position.set(lx, 1.12, 2.65);
    pagoda.add(ped);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.36, 0.28), lionMat);
    body.position.set(lx, 1.46, 2.65);
    pagoda.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), lionMat);
    head.position.set(lx, 1.72, 2.68);
    pagoda.add(head);
  });

  // Dark carved-bronze relief band circling the dome base
  const bronzeBand = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.65, 0.72, 36), bronzeMat);
  bronzeBand.position.y = 2.66;
  pagoda.add(bronzeBand);

  // Iconic white hemispherical dome (anda)
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.58, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.56),
    whiteMat
  );
  dome.position.y = 2.95;
  pagoda.add(dome);

  // 4 recessed golden arched Buddha niches facing N/S/E/W
  for (let i = 0; i < 4; i++) {
    const ng = new THREE.Group();
    ng.rotation.y = (i * Math.PI) / 2;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.2), whiteMat);
    frame.position.set(0, 2.95, 1.52);
    ng.add(frame);

    const archTop = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 16), whiteMat);
    archTop.rotation.x = Math.PI / 2;
    archTop.position.set(0, 3.41, 1.52);
    ng.add(archTop);

    const recess = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.76, 0.08), goldMat);
    recess.position.set(0, 2.94, 1.61);
    ng.add(recess);

    const buddha = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), goldMat);
    buddha.position.set(0, 2.86, 1.66);
    ng.add(buddha);

    pagoda.add(ng);
  }

  // Square harmika plinth above dome
  const harmika = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.58, 0.95), whiteMat);
  harmika.position.y = 4.62;
  pagoda.add(harmika);

  const harmikaCap = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.14, 1.16), railMat);
  harmikaCap.position.y = 4.95;
  pagoda.add(harmikaCap);

  // Tiered umbrella spire (chattravali)
  const spireCore = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 1.9, 12), whiteMat);
  spireCore.position.y = 5.95;
  pagoda.add(spireCore);

  [0.52, 0.46, 0.4, 0.34, 0.28].forEach((r, idx) => {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.9, 0.1, 20), railMat);
    disc.position.y = 5.25 + idx * 0.3;
    pagoda.add(disc);
  });

  // Crowned golden finial
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.52, 12), goldMat);
  finial.position.y = 7.05;
  pagoda.add(finial);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), goldMat);
  orb.position.y = 7.36;
  pagoda.add(orb);

  // Soft warm glow illuminating the white dome & golden Buddha niches
  const glow = new THREE.PointLight(0xffe199, 6.5, 9, 1.6);
  glow.position.set(0, 3.6, 2.2);
  pagoda.add(glow);

  // Surrounding tall Himalayan dhupi (Cryptomeria) pines flanking the pagoda ridge
  [
    [-3.1, -1.8, 3.2],
    [-2.4, -2.5, 2.7],
    [2.9, -1.9, 3.0],
    [3.5, -1.1, 2.5],
    [-3.6, 0.4, 2.4]
  ].forEach(([tx, tz, h]) => {
    const tree = new THREE.Mesh(new THREE.ConeGeometry(0.68, h, 8), pineMat);
    tree.position.set(tx, h / 2, tz);
    pagoda.add(tree);
  });

  scene.add(pagoda);
}

function buildFogLayer(nodes) {
  while (fogGroup.children.length) fogGroup.remove(fogGroup.children[0]);
  const ghoom = nodes.find((n) => n.id === 'ghoom') || { lat: 27.0086, lng: 88.2471 };
  const p = geoToWorld(ghoom.lat, ghoom.lng);
  const baseY = elevToY(2250) + 0.5;

  const mistMat = new THREE.MeshStandardMaterial({
    color: 0xcfdcd6,
    transparent: true,
    opacity: 0.14,
    roughness: 1.0,
    depthWrite: false
  });

  [
    [0, 0, 4.2, 0.5, 3.0],
    [-2.8, 0.2, 3.2, 0.45, 2.5],
    [2.6, -0.1, 2.9, 0.42, 2.4]
  ].forEach(([ox, oy, rx, ry, rz]) => {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), mistMat);
    puff.scale.set(rx, ry, rz);
    puff.position.set(p.x + ox, baseY + oy, p.z + ox * 0.35);
    fogGroup.add(puff);
  });
}

function updateRoadsAndPins(nodes, routes) {
  if (!roadsGroup || !pinsGroup) return;
  while (roadsGroup.children.length) roadsGroup.remove(roadsGroup.children[0]);
  while (pinsGroup.children.length) pinsGroup.remove(pinsGroup.children[0]);

  (routes || []).forEach((ft) => {
    const coords = ft?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return;
    const nodeA = nodes.find((n) => n.id === ft.properties?.from);
    const nodeB = nodes.find((n) => n.id === ft.properties?.to);
    const status = getWorstStatus(nodeA, nodeB);
    const color = STATUS_HEX[status] || STATUS_HEX.smooth;

    const step = Math.max(1, Math.floor(coords.length / 48));
    const pts = [];
    for (let i = 0; i < coords.length; i += step) {
      const [lng, lat] = coords[i];
      const w = geoToWorld(lat, lng);
      pts.push(new THREE.Vector3(w.x, elevToY(sampleElevationMeters(lat, lng, nodes)) + 0.16, w.z));
    }
    const last = coords[coords.length - 1];
    const lastW = geoToWorld(last[1], last[0]);
    pts.push(new THREE.Vector3(lastW.x, elevToY(sampleElevationMeters(last[1], last[0], nodes)) + 0.16, lastW.z));

    if (pts.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(pts);

    // Reference-style glowing white core ribbon on clear/slow roads, vibrant amber/red on jams
    const isHot = status === 'jam' || status === 'blocked';
    const isSlow = status === 'slow';
    const ribbonColor = isHot ? color : isSlow ? 0xf59e0b : status === 'smooth' ? 0x34d399 : 0xeff7f2;
    const radius = isHot ? 0.145 : isSlow ? 0.115 : 0.085;

    roadsGroup.add(new THREE.Mesh(
      new THREE.TubeGeometry(curve, Math.min(80, pts.length * 2), radius, 6, false),
      new THREE.MeshBasicMaterial({
        color: ribbonColor,
        transparent: true,
        opacity: isHot ? 0.95 : isSlow ? 0.88 : status === 'none' ? 0.45 : 0.82
      })
    ));

    // Soft dashed outer highlight for main NH-110 corridor
    if (ft.properties?.corridor === 'nh110') {
      const lineGeom = new THREE.BufferGeometry().setFromPoints(curve.getPoints(70).map((v) => new THREE.Vector3(v.x, v.y + 0.09, v.z)));
      const line = new THREE.Line(
        lineGeom,
        new THREE.LineDashedMaterial({
          color: 0xffffff,
          dashSize: 0.45,
          gapSize: 0.32,
          transparent: true,
          opacity: 0.85
        })
      );
      line.computeLineDistances();
      roadsGroup.add(line);
    }
  });

  // Minimalist circular node beacons inspired by reference blue/white pin discs
  (nodes || []).forEach((node) => {
    const w = geoToWorld(node.lat, node.lng);
    const groundY = elevToY(Number(node.elevation) || sampleElevationMeters(node.lat, node.lng, nodes));
    const color = STATUS_HEX[node.status] || STATUS_HEX.none;

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(node.status === 'blocked' ? 0.34 : node.status === 'jam' ? 0.28 : 0.2, 16, 12),
      new THREE.MeshBasicMaterial({ color })
    );
    beacon.position.set(w.x, groundY + 0.42, w.z);
    beacon.userData.id = node.id;
    pinsGroup.add(beacon);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.44, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(w.x, groundY + 0.4, w.z);
    pinsGroup.add(halo);
  });
}

function animate() {
  animId = requestAnimationFrame(animate);
  if (paused) return;
  if (controls) controls.update();
  if (radarRing) {
    radarRing.rotation.y += 0.0022;
  }
  if (fogGroup) {
    const t = Date.now() * 0.0004;
    fogGroup.children.forEach((puff, idx) => {
      puff.position.x += Math.sin(t + idx) * 0.002;
    });
  }
  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }
}

function resize() {
  const host = hostEl;
  if (!host || !renderer || !camera) return;
  const w = host.clientWidth || window.innerWidth;
  const h = host.clientHeight || window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}

export function init3D(host, { nodes, routes, onPick }) {
  if (!host) return;
  pickHandler = onPick || null;
  if (initialized && host !== hostEl) dispose3D();
  hostEl = host;
  if (initialized) {
    updateRoadsAndPins(nodes, routes);
    resize();
    return;
  }

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d171b);
  scene.fog = new THREE.FogExp2(0x0d171b, 0.022);

  const w = host.clientWidth || window.innerWidth;
  const h = host.clientHeight || window.innerHeight;
  camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 180);
  camera.position.set(16, 15, 25);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  host.innerHTML = '';
  host.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.enablePan = false;
  controls.maxPolarAngle = Math.PI / 2.25;
  controls.minDistance = 12;
  controls.maxDistance = 48;
  controls.target.set(0.5, 2.0, -7.8);
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.35;

  // Dramatic moody mountain lighting matching reference contrast
  scene.add(new THREE.HemisphereLight(0xa3bdb4, 0x0b1214, 0.95));
  const key = new THREE.DirectionalLight(0xeef6f0, 1.45);
  key.position.set(18, 22, 12);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x5d8f68, 0.65);
  rim.position.set(-20, 10, -16);
  scene.add(rim);

  roadsGroup = new THREE.Group();
  pinsGroup = new THREE.Group();
  fogGroup = new THREE.Group();
  scene.add(roadsGroup, pinsGroup, fogGroup);

  buildTerrainMesh(nodes || []);
  buildCapitalClockTower(nodes || []);
  buildPeacePagoda(nodes || []);
  buildRadarMarker(nodes || []);
  buildFogLayer(nodes || []);
  updateRoadsAndPins(nodes || [], routes || []);

  window.addEventListener('resize', resize);
  ro = new ResizeObserver(resize);
  ro.observe(host);

  // Tap a junction beacon to open it (a tap, not the end of a drag).
  const ray = new THREE.Raycaster();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || !pickHandler) return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    ray.params.Points = { threshold: 0.4 };
    const hit = ray.intersectObjects(pinsGroup.children, false).find((h) => h.object.userData.id);
    if (hit) { controls.autoRotate = false; pickHandler(hit.object.userData.id); }
  });
  controls.addEventListener('start', () => { controls.autoRotate = false; });
  initialized = true;
  if (!animId) animate();
}

export function update3D(nodes, routes) {
  if (!initialized) return;
  updateRoadsAndPins(nodes, routes);
}

export function setPaused(val) {
  paused = Boolean(val);
}

export function setFogVisible(val) {
  if (fogGroup) fogGroup.visible = Boolean(val);
}

export function dispose3D() {
  if (animId) cancelAnimationFrame(animId);
  animId = null;
  window.removeEventListener('resize', resize);
  ro?.disconnect();
  ro = null;
  controls?.dispose();
  scene?.traverse((o) => {
    o.geometry?.dispose?.();
    const m = o.material;
    (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => { x.map?.dispose?.(); x.dispose?.(); });
  });
  renderer?.dispose();
  renderer?.domElement?.remove();
  scene = camera = renderer = controls = roadsGroup = pinsGroup = fogGroup = radarRing = null;
  hostEl = null;
  pickHandler = null;
  initialized = false;
  paused = false;
}
