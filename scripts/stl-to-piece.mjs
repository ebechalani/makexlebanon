#!/usr/bin/env node
/**
 * Turns a binary STL file into the numbers the 3D stage of the simulators draws a game element
 * from (src/simulator/ui/stage3d/pieces-data.ts).
 *
 *   node scripts/stl-to-piece.mjs FILE.stl
 *
 * It prints, for every separate solid in the file, its size and a ready-made entry: the corner
 * points (each once, in hundredths of a millimetre) and the triangles as numbers of those points.
 * A solid is re-centred: the middle of its footprint comes to 0, 0 and its underside to height 0.
 * The STL is read as a 3D-printing file is: x to the right, y to the back, z up, in millimetres.
 *
 * Nothing is written anywhere: copy the entry you want into pieces-data.ts.
 */
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('usage: node scripts/stl-to-piece.mjs FILE.stl');
  process.exit(2);
}
const bytes = readFileSync(file);
const count = bytes.readUInt32LE(80);
if (bytes.length !== 84 + 50 * count) {
  console.error('This is not a binary STL file (a text STL must be saved as binary first).');
  process.exit(1);
}

/** every corner once: "x,y,z" in hundredths of a millimetre -> its number */
const numberOf = new Map();
const corners = [];
const triangles = [];
for (let i = 0; i < count; i++) {
  const at = 84 + 50 * i + 12;
  const triangle = [];
  for (let k = 0; k < 3; k++) {
    const p = [0, 1, 2].map((j) => Math.round(bytes.readFloatLE(at + 12 * k + 4 * j) * 100));
    const key = p.join(',');
    let n = numberOf.get(key);
    if (n === undefined) {
      n = corners.length;
      numberOf.set(key, n);
      corners.push(p);
    }
    triangle.push(n);
  }
  // (a triangle squeezed to a line by the rounding draws nothing)
  if (triangle[0] !== triangle[1] && triangle[1] !== triangle[2] && triangle[0] !== triangle[2]) triangles.push(triangle);
}

// ---- the separate solids: triangles that share a corner belong together
const group = corners.map((_, i) => i);
const find = (i) => {
  while (group[i] !== i) {
    group[i] = group[group[i]];
    i = group[i];
  }
  return i;
};
for (const [a, b, c] of triangles) {
  group[find(b)] = find(a);
  group[find(c)] = find(a);
}
const solids = new Map();
for (const triangle of triangles) {
  const root = find(triangle[0]);
  if (!solids.has(root)) solids.set(root, []);
  solids.get(root).push(triangle);
}

let n = 0;
for (const list of [...solids.values()].sort((a, b) => a.length - b.length)) {
  n++;
  const used = [...new Set(list.flat())];
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const i of used) for (let j = 0; j < 3; j++) {
    min[j] = Math.min(min[j], corners[i][j]);
    max[j] = Math.max(max[j], corners[i][j]);
  }
  // The footprint is centred on what stands on the table: the corners of the underside.
  const floor = used.filter((i) => corners[i][2] === min[2]);
  const fx = [Math.min(...floor.map((i) => corners[i][0])), Math.max(...floor.map((i) => corners[i][0]))];
  const fy = [Math.min(...floor.map((i) => corners[i][1])), Math.max(...floor.map((i) => corners[i][1]))];
  const cx = Math.round((fx[0] + fx[1]) / 2);
  const cy = Math.round((fy[0] + fy[1]) / 2);
  const renumber = new Map(used.map((i, at) => [i, at]));
  const points = used.flatMap((i) => [corners[i][0] - cx, corners[i][1] - cy, corners[i][2] - min[2]]);
  const faces = list.flatMap((t) => t.map((i) => renumber.get(i)));
  const mm = (v) => (v / 100).toFixed(2);
  console.log(`// solid ${n}: ${list.length} triangles, ${used.length} corners`);
  console.log(`//   whole size      ${mm(max[0] - min[0])} x ${mm(max[1] - min[1])} x ${mm(max[2] - min[2])} mm (x, y, height)`);
  console.log(`//   on the table    ${mm(fx[1] - fx[0])} x ${mm(fy[1] - fy[0])} mm`);
  console.log(`//   reaches         x ${mm(min[0] - cx)} .. ${mm(max[0] - cx)}, y ${mm(min[1] - cy)} .. ${mm(max[1] - cy)}, height 0 .. ${mm(max[2] - min[2])}`);
  console.log(`{ points: [${points.join(',')}], faces: [${faces.join(',')}] },`);
  console.log('');
}
