/**
 * Can the browser show the 3D stage, and what did the student choose (./availability.ts):
 *
 *   - canShow3D answers false where the browser does not know WebGL 2 - without creating
 *     anything, which is the case of every test of this repository -, is not fooled by a canvas
 *     that answers every context name with a 2D context, asks the browser once, gives the probe's
 *     picture back, and stays false once the stage has reported a failure;
 *   - the choice has one key of its own, starts as "3D wanted, the whole field", keeps what is
 *     right of any value read back, and neither reading nor writing ever throws: no storage, a
 *     storage that throws, a full one, broken JSON, somebody else's value;
 *   - prefersReducedMotion is safe where matchMedia does not exist.
 *
 * Node has no document, no window and no localStorage: each test brings the stand-ins it needs
 * and takes them away again.
 *
 * Run with:  npx tsx --test src/simulator/ui/stage3d/availability.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { storageKey } from '../storage';
import {
  DEFAULT_STAGE3D_CHOICE,
  STAGE3D_KEY,
  canShow3D,
  forget3DAnswer,
  loadStage3DChoice,
  prefersReducedMotion,
  readStage3DChoice,
  report3DFailed,
  saveStage3DChoice,
  type Stage3DChoice,
} from './availability';
import { CAMERA_MODES } from './camera';

// =============================================================================================
// Stand-ins
// =============================================================================================

/** Runs `body` with these globals in place (a value, or `get` for one that is worked out - or throws - when it is read), and puts back what was there. */
function withGlobals(globals: Record<string, { value: unknown } | { get: () => unknown }>, body: () => void): void {
  const before = new Map<string, PropertyDescriptor | undefined>();
  for (const [name, how] of Object.entries(globals)) {
    before.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, 'get' in how ? { get: how.get, configurable: true } : { value: how.value, configurable: true, writable: true });
  }
  try {
    body();
  } finally {
    for (const [name, descriptor] of before) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete (globalThis as Record<string, unknown>)[name];
    }
  }
}

/** What a browser that knows WebGL 2 would hand out. */
class FakeWebGL2 {
  lost = false;
  givenBack = 0;
  isContextLost(): boolean {
    return this.lost;
  }
  getExtension(name: string): unknown {
    return name === 'WEBGL_lose_context' ? { loseContext: () => void this.givenBack++ } : null;
  }
}

interface FakeCanvas {
  width: number;
  height: number;
  asked: string[];
  getContext(name: string): unknown;
}

/** A document whose canvases answer getContext with `context(name)`; it counts the canvases it made. */
function fakeDocument(context: (name: string) => unknown): { document: { createElement(tag: string): FakeCanvas }; canvases: FakeCanvas[] } {
  const canvases: FakeCanvas[] = [];
  return {
    canvases,
    document: {
      createElement(tag: string): FakeCanvas {
        assert.equal(tag, 'canvas');
        const canvas: FakeCanvas = {
          width: 300,
          height: 150,
          asked: [],
          getContext(name: string): unknown {
            this.asked.push(name);
            return context(name);
          },
        };
        canvases.push(canvas);
        return canvas;
      },
    },
  };
}

/** A document that must not be touched. */
const UNTOUCHABLE = {
  createElement(): never {
    throw new Error('a canvas was created');
  },
};

/** Runs `body` with a localStorage of its own (Node has none). */
function withStorage(body: (store: Map<string, string>) => void): void {
  const store = new Map<string, string>();
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, String(value)),
    removeItem: (key: string) => void store.delete(key),
  };
  withGlobals({ localStorage: { value: storage } }, () => body(store));
}

// =============================================================================================
// Can the browser draw it?
// =============================================================================================

test('under Node, as in every test of this repository, the 3D stage cannot be shown - and nothing is created to find that out', () => {
  forget3DAnswer();
  assert.equal(typeof WebGL2RenderingContext, 'undefined', 'Node does not know WebGL 2');
  assert.equal(typeof document, 'undefined');
  assert.equal(canShow3D(), false, 'no document at all');

  // with a document whose createElement throws: still false, and the document was not asked
  forget3DAnswer();
  withGlobals({ document: { value: UNTOUCHABLE } }, () => {
    assert.equal(canShow3D(), false);
    assert.equal(canShow3D(), false);
  });

  // with the stand-in of the stage tests - a canvas that answers ANY context name with a recording 2D context -
  // and no WebGL 2 in the browser: false, and not one canvas was made
  forget3DAnswer();
  const standIn = fakeDocument(() => ({ fillRect() {}, getExtension: () => null, isContextLost: () => false }));
  withGlobals({ document: { value: standIn.document } }, () => {
    assert.equal(canShow3D(), false);
  });
  assert.equal(standIn.canvases.length, 0);
  forget3DAnswer();
});

test('a browser that knows WebGL 2 and hands out a picture: yes - asked once, on a canvas of one pixel, and the picture is given back', () => {
  forget3DAnswer();
  const contexts: FakeWebGL2[] = [];
  const page = fakeDocument((name) => {
    if (name !== 'webgl2') return null;
    contexts.push(new FakeWebGL2());
    return contexts[contexts.length - 1];
  });
  withGlobals({ WebGL2RenderingContext: { value: FakeWebGL2 }, document: { value: page.document } }, () => {
    assert.equal(canShow3D(), true);
    assert.equal(canShow3D(), true);
    assert.equal(canShow3D(), true);
  });
  assert.equal(page.canvases.length, 1, 'the browser was asked once');
  assert.deepEqual(page.canvases[0].asked, ['webgl2']);
  assert.deepEqual([page.canvases[0].width, page.canvases[0].height], [1, 1]);
  assert.equal(contexts.length, 1);
  assert.equal(contexts[0].givenBack, 1, 'the picture of the probe was given back');
  // the answer is remembered for the visit: also when the browser is gone (nothing is asked again)
  withGlobals({ document: { value: UNTOUCHABLE } }, () => assert.equal(canShow3D(), true));
  assert.equal(canShow3D(), true);
  forget3DAnswer();
  assert.equal(canShow3D(), false, 'asked afresh: Node has no WebGL 2');
  forget3DAnswer();
});

test('a canvas that answers "webgl2" with something that is no WebGL 2 picture does not fool the probe', () => {
  const cases: Array<[what: string, context: (name: string) => unknown]> = [
    ['a 2D context for every name (the stand-in of the stage tests)', () => ({ fillRect() {}, isContextLost: () => false, getExtension: () => null })],
    ['nothing', () => null],
    ['undefined', () => undefined],
    ['a look-alike that is not made by the browser', () => ({ isContextLost: () => false, getExtension: () => ({ loseContext() {} }) })],
    ['a number', () => 1],
  ];
  for (const [what, context] of cases) {
    forget3DAnswer();
    const page = fakeDocument(context);
    withGlobals({ WebGL2RenderingContext: { value: FakeWebGL2 }, document: { value: page.document } }, () => {
      assert.equal(canShow3D(), false, what);
      assert.equal(canShow3D(), false, what);
    });
    assert.equal(page.canvases.length, 1, `${what}: asked once, remembered`);
    assert.deepEqual(page.canvases[0].asked, ['webgl2']);
  }
  forget3DAnswer();
});

test('a browser that fails while it is asked: no, and nothing is thrown', () => {
  // the picture is lost at once (the graphics card is switched off)
  forget3DAnswer();
  const lost = new FakeWebGL2();
  lost.lost = true;
  withGlobals({ WebGL2RenderingContext: { value: FakeWebGL2 }, document: { value: fakeDocument(() => lost).document } }, () => assert.equal(canShow3D(), false));
  assert.equal(lost.givenBack, 1, 'given back all the same');

  // getContext throws
  forget3DAnswer();
  const throwing = fakeDocument(() => {
    throw new Error('no graphics');
  });
  withGlobals({ WebGL2RenderingContext: { value: FakeWebGL2 }, document: { value: throwing.document } }, () => assert.equal(canShow3D(), false));
  assert.equal(throwing.canvases.length, 1);

  // the document cannot make a canvas
  forget3DAnswer();
  withGlobals({ WebGL2RenderingContext: { value: FakeWebGL2 }, document: { value: UNTOUCHABLE } }, () => assert.equal(canShow3D(), false));

  // WebGL 2 is known but there is no document (a worker, the server)
  forget3DAnswer();
  withGlobals({ WebGL2RenderingContext: { value: FakeWebGL2 } }, () => assert.equal(canShow3D(), false));

  // a picture that cannot be given back (no such extension) is still a picture
  forget3DAnswer();
  const plain = new FakeWebGL2();
  plain.getExtension = () => null;
  withGlobals({ WebGL2RenderingContext: { value: FakeWebGL2 }, document: { value: fakeDocument(() => plain).document } }, () => assert.equal(canShow3D(), true));
  forget3DAnswer();
});

test('the stage reports that it failed after all: from then on the answer is no, for this visit, and the browser is not asked again', () => {
  forget3DAnswer();
  const page = fakeDocument(() => new FakeWebGL2());
  withGlobals({ WebGL2RenderingContext: { value: FakeWebGL2 }, document: { value: page.document } }, () => {
    assert.equal(canShow3D(), true);
    report3DFailed();
    assert.equal(canShow3D(), false);
    assert.equal(canShow3D(), false);
    report3DFailed();
    assert.equal(canShow3D(), false);
    assert.equal(page.canvases.length, 1, 'no second probe');
  });
  // a failure that is reported before anybody asked counts too
  forget3DAnswer();
  const fresh = fakeDocument(() => new FakeWebGL2());
  withGlobals({ WebGL2RenderingContext: { value: FakeWebGL2 }, document: { value: fresh.document } }, () => {
    report3DFailed();
    assert.equal(canShow3D(), false);
    assert.equal(fresh.canvases.length, 0);
    // (the next visit - here: the answer forgotten - asks the browser afresh)
    forget3DAnswer();
    assert.equal(canShow3D(), true);
  });
  forget3DAnswer();
});

// =============================================================================================
// What the student chose
// =============================================================================================

test('the one key of the 3D stage: in the style of the simulator, and no key of a game', () => {
  assert.equal(STAGE3D_KEY, 'mbot2-sim:stage3d');
  // a game's keys have the game id and a name after the prefix: this one has a single part
  assert.ok(STAGE3D_KEY.startsWith(storageKey('', '').slice(0, 'mbot2-sim:'.length)));
  assert.equal(STAGE3D_KEY.split(':').length, 2);
  for (const game of ['fire-rescue', 'fire-rescue-junior', 'fire-chief', 'warehouse-sort', 'locker-room', 'fire-fighter', 'robot-en-fete', 'logistique-intelligente', 'drone', 'stage3d']) {
    for (const name of ['settings', 'workspace']) assert.notEqual(storageKey(game, name), STAGE3D_KEY);
  }
});

test('a first visit: the 3D stage is wanted, looking at the whole field - and nobody changes that', () => {
  assert.deepEqual(DEFAULT_STAGE3D_CHOICE, { wanted: true, look: 'field' });
  assert.ok(Object.isFrozen(DEFAULT_STAGE3D_CHOICE));
  assert.equal(Reflect.set(DEFAULT_STAGE3D_CHOICE, 'wanted', false), false);
  const first = readStage3DChoice(undefined);
  assert.deepEqual(first, DEFAULT_STAGE3D_CHOICE);
  assert.notEqual(first, DEFAULT_STAGE3D_CHOICE, 'a new object every time');
  first.wanted = false;
  first.look = 'close';
  assert.deepEqual(readStage3DChoice(undefined), { wanted: true, look: 'field' });
});

test('what is read back may be anything: each part that is right is kept, every other one is that of a first visit', () => {
  // nothing, or something that is no choice at all
  for (const value of [undefined, null, 0, 1, '', 'follow', true, false, [], [{ wanted: false }], () => ({ wanted: false }), Number.NaN]) {
    assert.deepEqual(readStage3DChoice(value), DEFAULT_STAGE3D_CHOICE, String(value));
  }
  // every right choice is kept as it is
  for (const wanted of [true, false]) {
    for (const look of CAMERA_MODES) assert.deepEqual(readStage3DChoice({ wanted, look }), { wanted, look });
  }
  // one part right, the other wrong or missing (an older page, a hand-edited value)
  assert.deepEqual(readStage3DChoice({ wanted: false }), { wanted: false, look: 'field' });
  assert.deepEqual(readStage3DChoice({ look: 'close' }), { wanted: true, look: 'close' });
  assert.deepEqual(readStage3DChoice({ wanted: 'no', look: 'follow' }), { wanted: true, look: 'follow' });
  assert.deepEqual(readStage3DChoice({ wanted: 0, look: 'follow' }), { wanted: true, look: 'follow' });
  assert.deepEqual(readStage3DChoice({ wanted: false, look: 'top' }), { wanted: false, look: 'field' });
  assert.deepEqual(readStage3DChoice({ wanted: false, look: 'Field' }), { wanted: false, look: 'field' });
  assert.deepEqual(readStage3DChoice({ wanted: false, look: ['close'] }), { wanted: false, look: 'field' });
  assert.deepEqual(readStage3DChoice({ wanted: null, look: null }), DEFAULT_STAGE3D_CHOICE);
  // what a newer or a foreign page wrote beside it is left out
  assert.deepEqual(readStage3DChoice({ wanted: false, look: 'close', quality: 'high', relief: true, view: { relief: true } }), { wanted: false, look: 'close' });
});

test('the choice is remembered between visits: all of it, or the part that changed', () => {
  withStorage((store) => {
    assert.deepEqual(loadStage3DChoice(), DEFAULT_STAGE3D_CHOICE, 'nothing remembered yet');
    assert.equal(store.size, 0, 'reading writes nothing');

    assert.deepEqual(saveStage3DChoice({ wanted: false, look: 'follow' }), { wanted: false, look: 'follow' });
    assert.deepEqual([...store.keys()], [STAGE3D_KEY], 'one key');
    assert.deepEqual(JSON.parse(store.get(STAGE3D_KEY) as string), { wanted: false, look: 'follow' });
    assert.deepEqual(loadStage3DChoice(), { wanted: false, look: 'follow' });

    // a part: the other part stays as it was remembered
    assert.deepEqual(saveStage3DChoice({ look: 'close' }), { wanted: false, look: 'close' });
    assert.deepEqual(saveStage3DChoice({ wanted: true }), { wanted: true, look: 'close' });
    assert.deepEqual(saveStage3DChoice({}), { wanted: true, look: 'close' });
    assert.deepEqual(saveStage3DChoice({ look: undefined, wanted: undefined }), { wanted: true, look: 'close' });
    assert.deepEqual(loadStage3DChoice(), { wanted: true, look: 'close' });
    // a part that is wrong changes nothing
    assert.deepEqual(saveStage3DChoice({ look: 'above' as Stage3DChoice['look'], wanted: 'yes' as unknown as boolean }), { wanted: true, look: 'close' });
    assert.deepEqual(JSON.parse(store.get(STAGE3D_KEY) as string), { wanted: true, look: 'close' });

    // every choice comes back as it was saved
    for (const wanted of [true, false]) {
      for (const look of CAMERA_MODES) {
        saveStage3DChoice({ wanted, look });
        assert.deepEqual(loadStage3DChoice(), { wanted, look });
      }
    }
    // the games' own keys are not touched
    store.set(storageKey('fire-rescue', 'settings'), '{"view":{"relief":true}}');
    saveStage3DChoice({ wanted: false });
    assert.equal(store.get(storageKey('fire-rescue', 'settings')), '{"view":{"relief":true}}');
    assert.equal(store.size, 2);
  });
});

test('the saved choice survives a broken storage: broken JSON, a foreign value, no storage, a storage that throws, a full one - never a throw, always a choice', () => {
  // what somebody else left under the key
  for (const text of ['', '{', 'undefined', 'null', 'true', '"follow"', '42', '[]', '[true,"close"]', '{"wanted":"false","look":7}', '{"WANTED":false}']) {
    withStorage((store) => {
      store.set(STAGE3D_KEY, text);
      assert.deepEqual(loadStage3DChoice(), DEFAULT_STAGE3D_CHOICE, text);
      // and it is put right by the next choice
      assert.deepEqual(saveStage3DChoice({ look: 'follow' }), { wanted: true, look: 'follow' });
      assert.deepEqual(JSON.parse(store.get(STAGE3D_KEY) as string), { wanted: true, look: 'follow' });
    });
  }
  // half right
  withStorage((store) => {
    store.set(STAGE3D_KEY, '{"wanted":false,"look":"orbit","more":[1,2]}');
    assert.deepEqual(loadStage3DChoice(), { wanted: false, look: 'field' });
    assert.deepEqual(saveStage3DChoice({ look: 'close' }), { wanted: false, look: 'close' });
  });

  // no storage at all (Node; a browser with storage switched off)
  assert.equal(typeof localStorage, 'undefined');
  assert.deepEqual(loadStage3DChoice(), DEFAULT_STAGE3D_CHOICE);
  assert.deepEqual(saveStage3DChoice({ wanted: false, look: 'close' }), { wanted: false, look: 'close' }, 'the answer is the choice, although it could not be written down');
  assert.deepEqual(loadStage3DChoice(), DEFAULT_STAGE3D_CHOICE);

  // a storage that may not even be looked at (a private window of some browsers)
  withGlobals(
    {
      localStorage: {
        get: () => {
          throw new Error('SecurityError');
        },
      },
    },
    () => {
      assert.deepEqual(loadStage3DChoice(), DEFAULT_STAGE3D_CHOICE);
      assert.deepEqual(saveStage3DChoice({ look: 'follow' }), { wanted: true, look: 'follow' });
    },
  );

  // a storage whose every call throws
  const broken = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  };
  withGlobals({ localStorage: { value: broken } }, () => {
    assert.deepEqual(loadStage3DChoice(), DEFAULT_STAGE3D_CHOICE);
    assert.deepEqual(saveStage3DChoice({ wanted: false }), { wanted: false, look: 'field' });
  });

  // a full storage: reading works, writing throws - what was remembered stays
  const store = new Map<string, string>([[STAGE3D_KEY, '{"wanted":false,"look":"follow"}']]);
  const full = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => undefined,
  };
  withGlobals({ localStorage: { value: full } }, () => {
    assert.deepEqual(loadStage3DChoice(), { wanted: false, look: 'follow' });
    assert.deepEqual(saveStage3DChoice({ look: 'close' }), { wanted: false, look: 'close' });
    assert.deepEqual(loadStage3DChoice(), { wanted: false, look: 'follow' });
  });

  // a storage that gives back something that is no text
  const odd = { getItem: () => 12 as unknown as string, setItem: () => undefined, removeItem: () => undefined };
  withGlobals({ localStorage: { value: odd } }, () => assert.deepEqual(loadStage3DChoice(), DEFAULT_STAGE3D_CHOICE));
});

// =============================================================================================
// Less movement
// =============================================================================================

test('less movement: asked of the system where it can be asked, and no where it cannot', () => {
  // Node: no window
  assert.equal(typeof window, 'undefined');
  assert.equal(prefersReducedMotion(), false);
  // a window without matchMedia (an old browser, the stand-in of a test)
  withGlobals({ window: { value: {} } }, () => assert.equal(prefersReducedMotion(), false));
  withGlobals({ window: { value: { matchMedia: 'no function' } } }, () => assert.equal(prefersReducedMotion(), false));
  // the system asks for less movement / does not
  const asked: string[] = [];
  const media = (matches: unknown) => ({
    matchMedia: (query: string) => {
      asked.push(query);
      return { matches, media: query, addEventListener() {}, removeEventListener() {} };
    },
  });
  withGlobals({ window: { value: media(true) } }, () => assert.equal(prefersReducedMotion(), true));
  withGlobals({ window: { value: media(false) } }, () => assert.equal(prefersReducedMotion(), false));
  assert.deepEqual(asked, ['(prefers-reduced-motion: reduce)', '(prefers-reduced-motion: reduce)']);
  // an answer that is no answer
  withGlobals({ window: { value: media(undefined) } }, () => assert.equal(prefersReducedMotion(), false));
  withGlobals({ window: { value: media('yes') } }, () => assert.equal(prefersReducedMotion(), false));
  withGlobals({ window: { value: { matchMedia: () => null } } }, () => assert.equal(prefersReducedMotion(), false));
  // matchMedia throws
  withGlobals(
    {
      window: {
        value: {
          matchMedia: () => {
            throw new Error('not here');
          },
        },
      },
    },
    () => assert.equal(prefersReducedMotion(), false),
  );
  // a window that may not be looked at
  withGlobals(
    {
      window: {
        get: () => {
          throw new Error('SecurityError');
        },
      },
    },
    () => assert.equal(prefersReducedMotion(), false),
  );
});
