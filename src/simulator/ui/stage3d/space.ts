/**
 * Where a point of the field is in the 3D picture.
 *
 * The field is measured as everywhere in the simulator (../../core/geometry.ts): millimetres,
 * the origin in the top-left corner of the mat, x to the right, y DOWN the mat, heights upwards
 * from the mat, and a heading of 0 that points up the mat and grows clockwise seen from above.
 *
 * The 3D picture keeps the millimetres and puts them on the three axes of three.js:
 *
 *     X = x of the mat          (to the right)
 *     Y = height above the mat  (up)
 *     Z = y of the mat          (towards the viewer who stands at the lower edge of the mat)
 *
 * so the mat lies in the plane Y = 0 and nothing is mirrored. A thing that faces `heading` is
 * built facing -Z (up the mat) and then turned about the Y axis by turnOf(heading).
 *
 * Plain numbers only (no three.js, no DOM), so it can be tested under Node.
 */

/** A point of the 3D picture: [X, Y, Z] in millimetres. */
export type Point3 = [number, number, number];

/** The place of a point of the field (x, y on the mat, `height` above it) in the 3D picture. */
export function placeOf(x: number, y: number, height = 0): Point3 {
  return [x, height, y];
}

/**
 * The turn about the Y axis (radians, as three.js counts it: anticlockwise seen from above) of a
 * thing that was built facing -Z and has the heading `heading` (radians, clockwise seen from above).
 */
export function turnOf(heading: number): number {
  return -heading;
}

/**
 * The place in the 3D picture of a point given in the frame of something that stands at (x, y)
 * with `heading`: `forward` mm ahead of it, `right` mm to its right, `height` mm above the mat.
 * (The same arithmetic as localToWorld in ../../core/geometry.ts.)
 */
export function placeAhead(x: number, y: number, heading: number, forward: number, right: number, height = 0): Point3 {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  return [x + forward * sin + right * cos, height, y - forward * cos + right * sin];
}
