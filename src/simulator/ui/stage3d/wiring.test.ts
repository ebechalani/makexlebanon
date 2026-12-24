/**
 * How the real 3D view is joined to the stage - the parts that can be checked without a
 * graphics card:
 *
 *   - no page downloads three.js, or any of the 3D models, before a student looks at the 3D view:
 *     everything the stage imports the ordinary way is free of them, and the one way in is the
 *     import() of ./world3d.ts in ./Stage3DLayer.tsx;
 *   - the Drone and Fire Cadet do not get the 3D stage's heavy code either;
 *   - under Node, and in the stand-in page of the tests, the browser "cannot draw it": the layer
 *     is never put on the stage, and the stage is the one it always was;
 *   - the stage hands the pointer to the layer in the places the layer needs, and nowhere else;
 *   - the words of the camera buttons are in both word tables, and no button is without a name;
 *   - the shapes of the organiser's game elements have the measures the organiser drew.
 *
 * The picture itself - WebGL - cannot be tested under Node. It is looked at in a browser.
 *
 * Run with:  npm run test:sim
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Box3 } from 'three';
import ts from 'typescript';
import { KIND_BUCKET, KIND_PERSON } from '../../fire-rescue/game';
import { EN_TEXT } from '../text/en';
import { FR_TEXT } from '../text/fr';
import { canShow3D } from './availability';
import { bucketPiece, disposePieces, personPiece } from './pieces';
import { BUCKET_PIECE, PERSON_PIECE } from './pieces-data';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(HERE, '../../..');
const ROOT = path.resolve(SRC, '..');
const read = (file: string): string => readFileSync(path.join(ROOT, file), 'utf8');
/** A source text without its comments. */
const code = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');

// =============================================================================================
// What each page downloads
// =============================================================================================

/** The file of this repository an import names (a package: null). */
function resolveSource(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith('@/')) base = path.join(SRC, spec.slice(2));
  else if (spec.startsWith('@content/')) base = path.join(ROOT, 'content', spec.slice('@content/'.length));
  else if (spec.startsWith('.')) base = path.resolve(path.dirname(from), spec);
  else return null;
  for (const ending of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) {
    const file = base + ending;
    try {
      if (readdirSync(path.dirname(file)).includes(path.basename(file)) && /\.(ts|tsx)$/.test(file)) return file;
    } catch {
      // (no such folder)
    }
  }
  return null;
}

/** What a file imports for its code (imports of types only are gone once it is compiled): the ordinary imports, and - apart - its import() calls. */
function importsOf(file: string): { now: string[]; later: string[] } {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const now: string[] = [];
  const later: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause;
      const named = clause?.namedBindings;
      const onlyTypes = clause?.isTypeOnly || (clause && !clause.name && named && ts.isNamedImports(named) && named.elements.length > 0 && named.elements.every((element) => element.isTypeOnly));
      if (!onlyTypes) now.push(node.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) && !node.isTypeOnly) {
      now.push(node.moduleSpecifier.text);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
      later.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { now, later };
}

/**
 * Everything a file brings along at once: the files of this repository (paths from its root) and
 * the packages, through ordinary imports only. With `later`: through import() too.
 */
function reachedFrom(entry: string, later: boolean): { files: Set<string>; packages: Set<string> } {
  const files = new Set<string>();
  const packages = new Set<string>();
  const queue = [path.join(ROOT, entry)];
  while (queue.length > 0) {
    const file = queue.pop() as string;
    const name = path.relative(ROOT, file);
    if (files.has(name)) continue;
    files.add(name);
    const found = importsOf(file);
    for (const spec of later ? [...found.now, ...found.later] : found.now) {
      const target = resolveSource(file, spec);
      if (target) queue.push(target);
      else if (!spec.endsWith('.css')) packages.add(spec);
    }
  }
  return { files, packages };
}

const STAGE3D = 'src/simulator/ui/stage3d/';
/** The files of the 3D stage that are heavy: three.js itself, and everything made with it. */
const HEAVY = ['world3d.ts', 'robot-model.ts', 'things-model.ts', 'marks-model.ts', 'pieces.ts', 'pieces-data.ts'].map((name) => STAGE3D + name);
const isThree = (name: string): boolean => name === 'three' || name.startsWith('three/');

test('no page downloads three.js or a 3D model before the 3D view is looked at: the stage reaches them only through one import()', () => {
  const screens = readdirSync(path.join(HERE, '..'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((folder) => readdirSync(path.join(HERE, '..', folder.name)).filter((name) => /(Loader|Simulator)\.tsx$/.test(name)).map((name) => `src/simulator/ui/${folder.name}/${name}`));
  // (the eight general screens, Fire Cadet and the Drone: each with its loader and its screen)
  assert.ok(screens.length >= 16, screens.join(', '));
  for (const entry of ['src/simulator/ui/StageCanvas.tsx', 'src/simulator/ui/SimulatorApp.tsx', ...screens]) {
    const { files, packages } = reachedFrom(entry, false);
    assert.deepEqual([...packages].filter(isThree), [], `${entry} brings three.js along`);
    assert.deepEqual(HEAVY.filter((file) => files.has(file)), [], `${entry} brings the 3D stage along`);
  }

  // The way in: the layer of the stage, and only with import().
  const stage = reachedFrom('src/simulator/ui/StageCanvas.tsx', false).files;
  assert.ok(stage.has(STAGE3D + 'Stage3DLayer.tsx') && stage.has(STAGE3D + 'availability.ts'));
  const layer = importsOf(path.join(HERE, 'Stage3DLayer.tsx'));
  assert.deepEqual(layer.later, ['./world3d']);
  // ... and that import() stands where the layer has found that the student wants the 3D picture: nowhere before
  const layerCode = code(read(STAGE3D + 'Stage3DLayer.tsx'));
  assert.equal(layerCode.split('import(').length - 1, 1);
  assert.match(layerCode, /if \(!wanted \|\| !holder\) return;[\s\S]{0,300}?import\('\.\/world3d'\)/);
  assert.ok(layerCode.indexOf('export function Stage3DLayer') < layerCode.indexOf("import('./world3d')"));
  const all = reachedFrom('src/simulator/ui/StageCanvas.tsx', true);
  for (const file of HEAVY) assert.ok(all.files.has(file), `${file} is not part of the 3D stage`);
  assert.ok([...all.packages].some(isThree));
  // (nobody else imports the 3D stage's code: it would come with that file's page)
  const users = readdirSync(path.join(HERE, '..'), { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.tsx?$/.test(name) && !/\.test\.ts$/.test(name) && !name.startsWith('stage3d'))
    .filter((name) => {
      const found = importsOf(path.join(HERE, '..', name));
      return [...found.now, ...found.later].some((spec) => spec.includes('stage3d/'));
    });
  assert.deepEqual(users, ['StageCanvas.tsx']);
});

test('the Drone gets nothing of the 3D stage, and Fire Cadet only the small layer - not three.js, not a model', () => {
  const drone = reachedFrom('src/simulator/ui/drone/DroneLoader.tsx', true);
  assert.deepEqual([...drone.files].filter((file) => file.startsWith(STAGE3D)), []);
  assert.deepEqual([...drone.packages].filter(isThree), []);
  // (Fire Cadet shows StageCanvas with painters of its own: the layer is in its bundle and is never put on its stage)
  const cadet = reachedFrom('src/simulator/ui/fire-cadet/FireCadetSimulator.tsx', false);
  assert.ok(cadet.files.has('src/simulator/ui/StageCanvas.tsx'));
  assert.deepEqual(HEAVY.filter((file) => cadet.files.has(file)), []);
});

// =============================================================================================
// The stage and its layer
// =============================================================================================

test('where the browser cannot draw it, the layer is never on the stage: under Node the answer is no', () => {
  assert.equal(typeof WebGL2RenderingContext, 'undefined');
  assert.equal(canShow3D(), false);
  const stage = code(read('src/simulator/ui/StageCanvas.tsx'));
  // one layer, behind the three conditions: the browser can, the student chose the 3D view, the game has no drawings of its own
  assert.equal(stage.split('<Stage3DLayer').length - 1, 1);
  assert.match(stage, /const layer3d = can3d && props\.options\.relief === true && props\.painters === undefined;/);
  assert.match(stage, /\{layer3d && \(\s*<Stage3DLayer/);
  // the browser is asked after the page is up, never while the page is made (the server and the browser make the same first picture)
  assert.match(stage, /const \[can3d, setCan3d\] = useState\(false\);\s*useEffect\(\(\) => setCan3d\(canShow3D\(\)\), \[\]\);/);
  // while the ruler shows the view from above the layer stays, and shows nothing
  assert.match(stage, /active=\{tilted\}/);
  // the layer comes after the canvas of the stage: that canvas stays the first one, which the tests and Fire Cadet take
  assert.ok(stage.indexOf('<canvas') < stage.indexOf('<Stage3DLayer'));
});

test('the stage asks the layer in every place that asks which view is shown, and paints nothing under its picture', () => {
  const stage = code(read('src/simulator/ui/StageCanvas.tsx'));
  // the point of the floor under the pointer, the robot under the pointer, and the painter
  assert.match(stage, /const layer = stage3dNow\(\);\s*if \(layer\) return layer\.floorPoint\(clientX - rect\.left, clientY - rect\.top\);/);
  // (the robot is asked for by the pixel: seen from low down its upper part has no floor under the pointer)
  assert.match(stage, /const layer = stage3dNow\(\);\s*if \(layer && canvas\) \{\s*const rect = canvas\.getBoundingClientRect\(\);\s*return layer\.robotAt\(pose, clientX - rect\.left, clientY - rect\.top, tolerance\);/);
  assert.match(stage, /const foot = layer\.footPixel\(\{ x: drag\.x, y: drag\.y, heading: drag\.heading \}\);\s*if \(!foot\) return false;/);
  assert.match(stage, /if \(stage3dNow\(\)\) return;\s*const p = propsRef\.current;\s*const scene: StageScene = \{/);
  // the 3D view is only ever shown in place of the tilted one
  assert.match(stage, /return layer && layer\.shown\(\) && reliefNow\(\) !== null \? layer : null;/);
  // a held robot stops the camera, and lets it go again; a press on nothing turns it
  // (the camera is told when the robot is taken hold of, and again when the view changes under a held robot: a layer that came onto the stage meanwhile was not there to hear it)
  assert.equal(stage.split('stage3dRef.current?.hold(true)').length - 1, 2);
  assert.match(stage, /const sameView = \(drag: HeldRobot\): void => \{\s*if \(viewKind\(\) === drag\.view\) return;\s*stage3dRef\.current\?\.hold\(true\);\s*holdFrom\(drag\);/);
  // (a press on the robot gives the stage the keyboard, as a press beside it does: the arrow keys go on from the drag)
  assert.match(stage, /event\.preventDefault\(\);\s*canvas\.focus\(\{ preventScroll: true \}\);\s*canvas\.setPointerCapture\(event\.pointerId\);/);
  assert.equal(stage.split('stage3dRef.current?.hold(false)').length - 1, 1);
  assert.equal(stage.split('turnCamera(event)').length - 1, 1);
  // (the turn ends when the button is let go, when the browser takes the pointer away, and when the button was let go out of sight)
  assert.equal(stage.split('stage3dRef.current?.turnEnd(event.pointerId)').length - 1, 3);
  // a mouse that turns the camera does nothing else: it is asked first
  assert.match(stage, /const onPointerMove = [\s\S]{0,400}?if \(stage3dRef\.current\?\.turnMove\(event\.pointerId, event\.clientX, event\.clientY\)\) return;\s*const drag = dragRef\.current;/);
  // a held robot is always let go, and the match is always told - also where the pointer has no floor under it, and when the browser takes the pointer away
  assert.equal(stage.split('letGo(drag, event.currentTarget, ').length - 1, 2);
  assert.match(stage, /stage3dRef\.current\?\.hold\(false\);[\s\S]{0,120}?propsRef\.current\.onPlace\(place \?\? \{ x: drag\.x, y: drag\.y, heading: drag\.heading \}, 'end'\);/);
  // the arrow keys follow the side the camera looks from
  assert.match(stage, /const quarter = stage3dNow\(\)\?\.quarter\(\) \?\? 0;/);
  // a browser that cannot make the picture after all loses the layer
  assert.match(stage, /const onFailed3d = useCallback\(\(\) => setCan3d\(false\), \[\]\);/);
  assert.match(stage, /onFailed=\{onFailed3d\}/);
  // the canvas is named after the picture that is shown
  for (const key of ['mat3dPlacing', 'mat3dWatching', 'matReliefPlacing', 'matReliefWatching', 'matPlacing', 'matWatching', 'matRuler']) assert.ok(stage.includes(`text.${key}`), key);
});

test('the layer: every button has a name from the word table, in both languages; the WebGL canvas takes no pointer and no name', () => {
  const layer = code(read(STAGE3D + 'Stage3DLayer.tsx'));
  assert.ok(layer.includes('useScreenText()'));
  const buttons = layer.split('<button').slice(1);
  assert.equal(buttons.length, 7);
  for (const button of buttons) {
    // (the tag ends at the end of its line: an arrow function in it has a '>' of its own)
    const tag = button.slice(0, button.indexOf('>\n'));
    assert.match(tag, /type="button"/);
    assert.match(tag, /aria-label=\{(?:text\.\w+|modeName)\}/, tag);
    assert.match(tag, /title=\{text\.\w+\}/, tag);
  }
  // each button says what it does
  for (const [act, name] of [
    ['press((w) => w.turnBy(-1))', 'cameraLeft'],
    ['press((w) => w.turnBy(1))', 'cameraRight'],
    ['press((w) => w.zoomStep(-1))', 'cameraCloser'],
    ['press((w) => w.zoomStep(1))', 'cameraFurther'],
    ['setWanted(false)', 'plainPicture'],
    ['setWanted(true)', 'fullPicture'],
  ] as const) {
    assert.ok(layer.includes(`onClick={${act}} aria-label={text.${name}}`), name);
  }
  assert.ok(layer.includes("const modeName = mode === 'field' ? text.cameraWhole : mode === 'follow' ? text.cameraBehind : text.cameraNear;"));
  // (no word of its own: what is said comes from the table)
  assert.doesNotMatch(layer, /(?:aria-label|title)="[^"]/);
  const words = [...new Set([...layer.matchAll(/text\.(\w+)/g)].map((m) => m[1] as string))].sort();
  assert.deepEqual(words, ['cameraBehind', 'cameraCloser', 'cameraFurther', 'cameraLeft', 'cameraNear', 'cameraNextHint', 'cameraRight', 'cameraTools', 'cameraTurnHint', 'cameraWhole', 'fullPicture', 'plainPicture']);
  for (const key of [...words, 'mat3dPlacing', 'mat3dWatching'] as const) {
    const en = (EN_TEXT as unknown as Record<string, unknown>)[key];
    const fr = (FR_TEXT as unknown as Record<string, unknown>)[key];
    assert.equal(typeof en, 'string', key);
    assert.equal(typeof fr, 'string', key);
    assert.notEqual(en, fr, key);
  }
  // the names of the canvas in the 3D view say the same as in the other views, about another picture
  assert.equal(EN_TEXT.mat3dPlacing.split('. ').slice(1).join('. '), EN_TEXT.matPlacing.split('. ').slice(1).join('. '));
  assert.equal(FR_TEXT.mat3dPlacing.split('. ').slice(1).join('. '), FR_TEXT.matPlacing.split('. ').slice(1).join('. '));
  // the holder of the WebGL canvas: nothing presses it, nothing reads it
  assert.match(layer, /aria-hidden="true"\s*className=\{`pointer-events-none absolute inset-0/);
  // ... and the WebGL canvas itself, which the 3D stage makes, asks for neither
  assert.doesNotMatch(code(read(STAGE3D + 'world3d.ts')), /pointerEvents|aria-label|tabIndex/);
});

// =============================================================================================
// The organiser's game elements
// =============================================================================================

test("the organiser's pieces: the bucket and the person have the measures of the drawing, and stand on the table", () => {
  // the stage hands the two drawings to the game elements under the kinds Fire Rescue gives its bucket and its person
  assert.equal(KIND_BUCKET, 'bucket');
  assert.equal(KIND_PERSON, 'person');
  assert.ok(code(read(STAGE3D + 'world3d.ts')).includes('createThingsModel(this.kit, { bucket: bucketPiece(), person: personPiece() })'));
  const bucket = bucketPiece();
  const person = personPiece();
  try {
    // the bucket: 40 x 40 mm on the table, 50 mm high, its rim 50 mm long
    assert.deepEqual(bucket.size, { halfWidth: 20, height: 50, halfDepth: 25, footWidth: 40, footDepth: 40 });
    // the person: 40 x 30 mm on the table, 76 mm to the top of its head, 50 mm from hand to hand
    assert.deepEqual(person.size, { halfWidth: 25, height: 76, halfDepth: 15, footWidth: 40, footDepth: 30 });
    for (const piece of [bucket, person]) {
      const box = new Box3().setFromBufferAttribute(piece.geometry.getAttribute('position') as never);
      assert.ok(Math.abs(box.min.y) < 1e-6 && Math.abs(box.max.y - piece.size.height) < 1e-6);
      assert.ok(Math.abs(box.min.x + piece.size.halfWidth) < 1e-6 && Math.abs(box.max.x - piece.size.halfWidth) < 1e-6);
      assert.ok(Math.abs(box.min.z + piece.size.halfDepth) < 1e-6 && Math.abs(box.max.z - piece.size.halfDepth) < 1e-6);
      assert.ok(piece.geometry.getAttribute('normal'));
    }
    // made once, shared
    assert.equal(bucketPiece().geometry, bucket.geometry);
  } finally {
    disposePieces();
  }
  assert.notEqual(bucketPiece().geometry, bucket.geometry);
  disposePieces();
  // the numbers: every triangle names three corners that exist
  for (const data of [BUCKET_PIECE, PERSON_PIECE]) {
    assert.equal(data.points.length % 3, 0);
    assert.equal(data.faces.length % 3, 0);
    const corners = data.points.length / 3;
    assert.ok(data.faces.every((n) => Number.isInteger(n) && n >= 0 && n < corners));
  }
  assert.equal(BUCKET_PIECE.faces.length / 3, 44);
  assert.equal(PERSON_PIECE.faces.length / 3, 1830);
});
