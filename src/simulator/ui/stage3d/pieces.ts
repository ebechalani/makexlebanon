/**
 * The shapes of the game elements the organiser drew for 3D printing, ready for the 3D stage.
 *
 * ./pieces-data.ts holds the numbers of each drawing. Here they become a geometry in the frame of
 * ./space.ts: millimetres, the middle of what stands on the table at X = 0, Z = 0, the table at
 * Y = 0. The x of the drawing is the X of the picture (the width `w` of a Body), its y is the
 * depth (the length `l` of a Body, +y of the drawing = up the mat) and its height is Y.
 *
 * A drawing is flat-sided: every triangle would show as a facet, also on a ball. So neighbouring
 * triangles that meet at less than CREASE_DEGREES are shaded as one curved surface, and a sharper
 * meeting stays an edge: the head of the person is round, the sides of the bucket are crisp.
 *
 * The geometries are made once, when first asked for, and shared by every element of that shape:
 * whoever uses them must not change them, and they are let go of with disposePieces().
 */
import { BufferAttribute, BufferGeometry } from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUCKET_PIECE, PERSON_PIECE, type PieceData } from './pieces-data';

/** Triangles that meet at less than this angle (degrees) are shaded as one curved surface. */
const CREASE_DEGREES = 32;

/** How far a piece reaches in the frame of the picture (mm): across, up and along. */
export interface PieceSize {
  /** half of its width where it is widest (X) */
  halfWidth: number;
  /** its height (Y) */
  height: number;
  /** half of its depth where it is deepest (Z) */
  halfDepth: number;
  /** the width and the depth of what stands on the table */
  footWidth: number;
  footDepth: number;
}

/** The sides of a piece: 'front' looks up the mat (where a thing that is not turned faces), 'back' down it, 'left' and 'right' across it. */
export type PieceSide = 'front' | 'back' | 'left' | 'right';

/**
 * A flat, upright place on the outside of a piece where the letter of the element is written
 * (R, G, B, Y: the drawing has no letters, but every other view of the field shows them).
 */
export interface Plate {
  /** the side of the piece it lies on */
  side: PieceSide;
  /** how far that side is from the middle of the piece, mm */
  out: number;
  /** the height of its middle above the table, mm */
  height: number;
}

export interface Piece {
  geometry: BufferGeometry;
  size: PieceSize;
  /** where its letter is written; every plate is a square of `plateSize` mm */
  plates: readonly Plate[];
  plateSize: number;
}

/** The letter places of a drawing: they are read off the drawing by hand, and a test holds them on its surface. */
interface Lettering {
  plates: readonly Plate[];
  plateSize: number;
}

/** The bucket: a letter in the middle of each of its four walls (flat from the table to the rim at 48 mm). */
const BUCKET_LETTERING: Lettering = {
  plateSize: 24,
  plates: [
    { side: 'front', out: 20, height: 24 },
    { side: 'back', out: 20, height: 24 },
    { side: 'left', out: 20, height: 24 },
    { side: 'right', out: 20, height: 24 },
  ],
};

/** The person: a letter on its chest and on its back (flat from the legs at 32 mm to the shoulders at 60 mm). */
const PERSON_LETTERING: Lettering = {
  plateSize: 18,
  plates: [
    { side: 'front', out: 15, height: 46 },
    { side: 'back', out: 15, height: 46 },
  ],
};

function build(data: PieceData, lettering: Lettering): Piece {
  const { points, faces } = data;
  const positions = new Float32Array(faces.length * 3);
  let halfWidth = 0;
  let height = 0;
  let halfDepth = 0;
  let footWidth = 0;
  let footDepth = 0;
  for (let i = 0; i < faces.length; i++) {
    const at = faces[i]! * 3;
    const x = points[at]! / 100;
    const y = points[at + 1]! / 100;
    const z = points[at + 2]! / 100;
    // (the drawing's y points to the back, which is -Z here: nothing is mirrored)
    positions[i * 3] = x;
    positions[i * 3 + 1] = z;
    positions[i * 3 + 2] = -y;
    halfWidth = Math.max(halfWidth, Math.abs(x));
    halfDepth = Math.max(halfDepth, Math.abs(y));
    height = Math.max(height, z);
    if (z === 0) {
      footWidth = Math.max(footWidth, 2 * Math.abs(x));
      footDepth = Math.max(footDepth, 2 * Math.abs(y));
    }
  }
  const flat = new BufferGeometry();
  flat.setAttribute('position', new BufferAttribute(positions, 3));
  const geometry = toCreasedNormals(flat, (CREASE_DEGREES * Math.PI) / 180);
  if (geometry !== flat) flat.dispose();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return { geometry, size: { halfWidth, height, halfDepth, footWidth, footDepth }, ...lettering };
}

const made = new Map<PieceData, Piece>();

function pieceOf(data: PieceData, lettering: Lettering): Piece {
  let piece = made.get(data);
  if (!piece) {
    piece = build(data, lettering);
    made.set(data, piece);
  }
  return piece;
}

/** The water bucket of Fire Rescue (40 x 40 mm on the table, 50 mm high, lips to 50 mm). */
export function bucketPiece(): Piece {
  return pieceOf(BUCKET_PIECE, BUCKET_LETTERING);
}

/** The person of Fire Rescue (40 x 30 mm on the table, 76 mm high with its head, arms to 50 mm). */
export function personPiece(): Piece {
  return pieceOf(PERSON_PIECE, PERSON_LETTERING);
}

/** Lets go of every geometry made here (the 3D stage is closed). They are made again when asked for. */
export function disposePieces(): void {
  for (const piece of made.values()) piece.geometry.dispose();
  made.clear();
}
