import {
  collectPieces,
  COUNT_MS,
  CURSOR,
  headlineOf,
  HEADLINE_MAX_MS,
  planEntrance,
  prepareEntrance,
  REVEAL_MS,
  SCAN_MS,
  TYPE_MS,
  type Piece,
} from './terminal-entrance';

const text = (value: string, fontSize = 13, plain = true): Piece => ({
  kind: 'text',
  text: value,
  fontSize,
  plain,
});
const graphic: Piece = { kind: 'graphic' };

describe('headlineOf', () => {
  it('is the text in the largest letter that is not a number', () => {
    const pieces = [text('// temas', 14), text('415', 168), text('El año de la comunidad', 60)];
    expect(headlineOf(pieces)).toBe(2);
  });

  it('takes the first on a tie and skips short or small texts', () => {
    expect(headlineOf([text('ia', 80), text('Uno largo', 34), text('Otro largo', 34)])).toBe(1);
    expect(headlineOf([text('conversaciones', 16), text('415', 72)])).toBe(-1);
  });

  it('leaves out a text with inline pieces inside', () => {
    expect(headlineOf([text('6 de cada 10', 64, false), text('Un titular', 30)])).toBe(1);
  });
});

describe('planEntrance', () => {
  it('types the command at 26 ms per character and then shows the note', () => {
    const { steps } = planEntrance({ command: 'wrapped --temas', note: true, pieces: [] });
    expect(steps).toEqual([
      { at: 0, duration: 15 * TYPE_MS, action: 'command' },
      { at: 15 * TYPE_MS + 120, duration: 0, action: 'note' },
    ]);
  });

  it('starts with the first piece when there is no command', () => {
    const { steps } = planEntrance({ command: null, note: false, pieces: [text('hola')] });
    expect(steps).toEqual([{ at: 0, duration: 0, action: 'show', piece: 0 }]);
  });

  it('brings the pieces in order, 1100 ms shared among them', () => {
    const pieces = Array.from({ length: 20 }, (_, index) => text(`fila ${index}`));
    const { steps, total } = planEntrance({ command: null, note: false, pieces });
    expect(steps.map(({ piece }) => piece)).toEqual(pieces.map((_, index) => index));
    expect(steps.map(({ at }) => at)).toEqual(pieces.map((_, index) => index * 55));
    expect(total).toBe(1100);
  });

  it('keeps the gap between 28 and 120 ms', () => {
    const gapOf = (count: number) => {
      const pieces = Array.from({ length: count }, () => text('x'));
      const { steps } = planEntrance({ command: null, note: false, pieces });
      return steps[1].at - steps[0].at;
    };
    expect(gapOf(2)).toBe(120);
    expect(gapOf(100)).toBe(28);
  });

  it('types the headline, capped at 900 ms, and waits for it before the next piece', () => {
    const short = planEntrance({
      command: null,
      note: false,
      pieces: [text('Meetup', 56), text('después')],
    });
    expect(short.steps[0]).toEqual({ at: 0, duration: 6 * TYPE_MS, action: 'type', piece: 0 });
    expect(short.steps[1].at).toBe(6 * TYPE_MS + 80);

    const long = planEntrance({
      command: null,
      note: false,
      pieces: [text('x'.repeat(80), 34), text('después')],
    });
    expect(long.steps[0].duration).toBe(HEADLINE_MAX_MS);
    expect(long.steps[1].at).toBe(HEADLINE_MAX_MS + 80);
  });

  it('counts the big numbers and unveils the graphics', () => {
    const { steps } = planEntrance({
      command: null,
      note: false,
      pieces: [text('415', 72), text('63', 11), graphic, text('1.094', 36)],
    });
    expect(steps.map(({ action, duration }) => [action, duration])).toEqual([
      ['count', COUNT_MS],
      ['show', 0],
      ['reveal', SCAN_MS],
      ['count', COUNT_MS],
    ]);
  });

  it('with reduced motion only counts the numbers, and takes no time', () => {
    const plan = planEntrance({
      command: 'wrapped --repo',
      note: true,
      pieces: [text('Un titular largo', 60), text('415', 72), graphic],
      reduced: true,
    });
    expect(plan).toEqual({
      steps: [{ at: 0, duration: COUNT_MS, action: 'count', piece: 1 }],
      total: 0,
    });
  });
});

/** jsdom applies no stylesheet: the size and the box of each element come from data attributes. */
const fakeStyles = () =>
  jest.spyOn(window, 'getComputedStyle').mockImplementation(
    (element) =>
      ({
        fontSize: `${(element as HTMLElement).dataset.size ?? 13}px`,
        borderTopWidth: (element as HTMLElement).dataset.box ? '1px' : '0px',
        borderRightWidth: '0px',
        borderBottomWidth: '0px',
        borderLeftWidth: '0px',
        backgroundColor: 'rgba(0, 0, 0, 0)',
      }) as CSSStyleDeclaration,
  );

const mount = (html: string) => {
  document.body.innerHTML = `<div id="stage">${html}</div><div id="overlay"></div>`;
  return {
    stage: document.getElementById('stage')!,
    overlay: document.getElementById('overlay')!,
    get: (id: string) => document.getElementById(id)!,
  };
};

const SCREEN = `
  <div><span>~/pcn $</span> <span data-wrapped-command>wrapped --eventos</span><span data-wrapped-cursor></span></div>
  <div data-wrapped-note id="note">&gt; datos hasta el 2 de octubre</div>
  <div data-wrapped-body>
    <div id="title">// eventos</div>
    <h2 id="name" data-size="56">Meetup de otoño</h2>
    <div id="number" data-size="48">206</div>
    <div id="small" data-size="11">63</div>
    <div id="chart" role="img"><div>12</div></div>
    <div id="card" data-box="1"><div id="first">fortune</div><div id="second">consejo</div></div>
  </div>`;

describe('prepareEntrance', () => {
  beforeEach(fakeStyles);
  afterEach(() => jest.restoreAllMocks());

  it('finds the pieces in the order of the page, a graphic as one piece', () => {
    const { stage } = mount(SCREEN);
    const ids = collectPieces(stage.querySelector('[data-wrapped-body]')!).map(({ id }) => id);
    expect(ids).toEqual(['title', 'name', 'number', 'small', 'chart', 'first', 'second']);
  });

  it('takes a name with a square beside it as one piece, hidden until its turn', () => {
    const { stage, overlay, get } = mount(`
      <div data-wrapped-body>
        <div id="count"><span>28</span> a favor</div>
        <div id="legend">
          <div id="favor"><div id="square" data-box="1"></div>a favor</div>
          <div id="against"><div data-box="1"></div>en contra</div>
        </div>
      </div>`);
    const body = stage.querySelector('[data-wrapped-body]')!;
    expect(collectPieces(body).map(({ id }) => id)).toEqual(['count', 'favor', 'against']);

    const entrance = prepareEntrance(stage, overlay, false);
    for (const id of ['count', 'favor', 'against']) expect(get(id).style.opacity).toBe('0');
    entrance.seek(0);
    expect(get('count').style.opacity).not.toBe('0');
    expect(get('favor').style.opacity).toBe('0');
    entrance.seek(120);
    expect(get('favor').style.opacity).not.toBe('0');
    expect(get('against').style.opacity).toBe('0');
    entrance.seek(240);
    expect(get('against').style.opacity).not.toBe('0');
  });

  it('hides everything first: the command empty, the note and the pieces unseen', () => {
    const { stage, overlay, get } = mount(SCREEN);
    prepareEntrance(stage, overlay, false);
    expect(stage.querySelector('[data-wrapped-command]')).toHaveTextContent('');
    for (const id of ['note', 'title', 'name', 'number', 'chart', 'first', 'second']) {
      expect(get(id).style.opacity).toBe('0');
    }
  });

  it('types the command with the cursor after it', () => {
    const { stage, overlay } = mount(SCREEN);
    const entrance = prepareEntrance(stage, overlay, false);
    const command = stage.querySelector('[data-wrapped-command]')!;
    const cursor = stage.querySelector('[data-wrapped-cursor]')!;
    entrance.seek(5 * TYPE_MS);
    expect(command).toHaveTextContent('wrapp');
    expect(cursor).toHaveTextContent(CURSOR);
    entrance.seek(17 * TYPE_MS);
    expect(command).toHaveTextContent('wrapped --eventos');
    expect(cursor).toHaveTextContent('');
  });

  it('types the headline letter by letter, keeping the room of the rest', () => {
    const { stage, overlay, get } = mount(SCREEN);
    const entrance = prepareEntrance(stage, overlay, false);
    // Command (17 characters), its pause, the note's pause and one piece before the headline.
    const start = 17 * TYPE_MS + 120 + 120 + 120;
    entrance.seek(start - 1);
    expect(get('name').style.opacity).toBe('0');

    entrance.seek(start + 6 * TYPE_MS + 1);
    const name = get('name');
    expect(name.style.opacity).not.toBe('0');
    expect(name.childNodes[0].textContent).toBe('Meetup');
    expect(name.childNodes[1].textContent).toBe(CURSOR);
    expect((name.childNodes[2] as HTMLElement).style.color).toBe('transparent');
    // The whole text is always there: nothing wraps differently while it is typed.
    expect(name.textContent!.replace(CURSOR, '')).toBe('Meetup de otoño');

    entrance.seek(start + 15 * TYPE_MS);
    expect(name.textContent).toBe('Meetup de otoño');
    expect(name.children).toHaveLength(0);
  });

  it('counts a big number from zero, slowing down at the end, and leaves a small one alone', () => {
    const { stage, overlay, get } = mount(SCREEN);
    const entrance = prepareEntrance(stage, overlay, false);
    const start = 17 * TYPE_MS + 360 + 15 * TYPE_MS + 80;
    const seen: number[] = [];
    for (let elapsed = 0; elapsed <= COUNT_MS; elapsed += 65) {
      entrance.seek(start + elapsed);
      seen.push(Number(get('number').textContent));
    }
    expect(seen[0]).toBe(0);
    expect(seen.at(-1)).toBe(206);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    // More than half of the way in the first half of the time.
    expect(seen[5]).toBeGreaterThan(160);
    entrance.seek(start + COUNT_MS + 500);
    expect(get('small')).toHaveTextContent('63');
  });

  it('unveils a graphic top to bottom behind a green line, and clears it up', () => {
    const { stage, overlay, get } = mount(SCREEN);
    const entrance = prepareEntrance(stage, overlay, false);
    const start = 17 * TYPE_MS + 360 + 15 * TYPE_MS + 80 + 2 * 120;
    entrance.seek(start + REVEAL_MS / 2);
    expect(get('chart').style.opacity).not.toBe('0');
    expect(get('chart').style.clipPath).toBe('inset(0 0 50% 0)');
    expect(overlay.children).toHaveLength(1);
    expect((overlay.children[0] as HTMLElement).style.height).toBe('2px');

    entrance.seek(start + SCAN_MS);
    expect(get('chart').style.clipPath).toBe('');
    expect(overlay.children).toHaveLength(0);
  });

  it('shows a box with its first content, never empty', () => {
    const { stage, overlay, get } = mount(SCREEN);
    const entrance = prepareEntrance(stage, overlay, false);
    const first = 17 * TYPE_MS + 360 + 15 * TYPE_MS + 80 + 3 * 120;
    expect(get('card').style.opacity).toBe('0');
    entrance.seek(first - 1);
    expect(get('card').style.opacity).toBe('0');
    entrance.seek(first);
    expect(get('card').style.opacity).not.toBe('0');
    expect(get('first').style.opacity).not.toBe('0');
    expect(get('second').style.opacity).toBe('0');
  });

  it('leaves the screen whole when it is cut short', () => {
    const { stage, overlay, get } = mount(SCREEN);
    const entrance = prepareEntrance(stage, overlay, false);
    entrance.seek(17 * TYPE_MS + 360 + 3 * TYPE_MS);
    entrance.finish();
    expect(stage.querySelector('[data-wrapped-command]')).toHaveTextContent('wrapped --eventos');
    expect(stage.querySelector('[data-wrapped-cursor]')).toHaveTextContent('');
    expect(get('name').textContent).toBe('Meetup de otoño');
    expect(get('number')).toHaveTextContent('206');
    for (const id of ['note', 'title', 'name', 'number', 'chart', 'card', 'first', 'second']) {
      expect(get(id).style.opacity).toBe('');
    }
    expect(overlay.children).toHaveLength(0);
  });

  it('with reduced motion hides nothing and types nothing, and the numbers still count', () => {
    const { stage, overlay, get } = mount(SCREEN);
    const entrance = prepareEntrance(stage, overlay, true);
    expect(entrance.total).toBe(0);
    entrance.seek(0);
    expect(stage.querySelector('[data-wrapped-command]')).toHaveTextContent('wrapped --eventos');
    for (const id of ['note', 'title', 'name', 'chart', 'card', 'second']) {
      expect(get(id).style.opacity).toBe('');
    }
    expect(get('name').textContent).toBe('Meetup de otoño');
    expect(get('number')).toHaveTextContent('0');
    entrance.seek(COUNT_MS / 2);
    expect(Number(get('number').textContent)).toBeGreaterThan(0);
    expect(Number(get('number').textContent)).toBeLessThan(206);
    entrance.seek(COUNT_MS);
    expect(get('number')).toHaveTextContent('206');
  });
});
