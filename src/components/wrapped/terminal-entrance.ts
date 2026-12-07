// How a screen of the wrapped comes in: like the output of a terminal. The command types itself,
// the date note follows, and then the content appears piece by piece in reading order; the
// headline is typed, the big numbers count up and the charts are unveiled top to bottom behind
// a green line. It is worked out from the DOM of whatever screen is mounted, so no screen knows
// about it: WrappedStory runs it once for all of them.

/** Per character, for the command and the headline. */
export const TYPE_MS = 26;
/** The most the headline takes to type, however long it is. */
export const HEADLINE_MAX_MS = 900;
/** How long a big number takes to count from zero. */
export const COUNT_MS = 650;
/** How long a chart, a photo or a grid of squares takes to be unveiled. */
export const REVEAL_MS = 650;
/** The green line: down the graphic in the first half, fading at the bottom in the second. */
export const SCAN_MS = 720;
/** The pieces share this time: the gap between two is it divided by how many there are... */
export const PIECES_MS = 1100;
/** ...but never shorter or longer than this. */
export const STEP_MIN_MS = 28;
export const STEP_MAX_MS = 120;
const AFTER_COMMAND_MS = 120;
const AFTER_NOTE_MS = 120;
const AFTER_HEADLINE_MS = 80;
/** The pause between the last piece and the screen's own time starting to run. */
export const SETTLE_MS = 250;

export const CURSOR = '▌';

const HEADLINE_MIN_PX = 28;
const NUMBER_MIN_PX = 22;

/** What the plan needs to know about a piece of the screen. */
export type Piece =
  { kind: 'graphic' } | { kind: 'text'; text: string; fontSize: number; plain: boolean };

export type Step = {
  at: number;
  duration: number;
  action: 'command' | 'note' | 'show' | 'type' | 'count' | 'reveal';
  /** Which piece, for everything but the command and the note. */
  piece?: number;
};

const isNumber = (piece: Piece) =>
  piece.kind === 'text' &&
  piece.plain &&
  piece.fontSize >= NUMBER_MIN_PX &&
  /^\d[\d.]*$/.test(piece.text);

/** The headline: the text in the largest letter that isn't a number (the first, on a tie). */
export const headlineOf = (pieces: Piece[]) => {
  let headline = -1;
  let largest = 0;
  pieces.forEach((piece, index) => {
    if (piece.kind !== 'text' || !piece.plain || isNumber(piece)) return;
    if (piece.text.length > 3 && piece.fontSize >= HEADLINE_MIN_PX && piece.fontSize > largest) {
      largest = piece.fontSize;
      headline = index;
    }
  });
  return headline;
};

/**
 * When each thing happens, in milliseconds from the screen coming in, and how long the whole
 * entrance takes. With reduced motion everything is there from the start and only the numbers
 * move.
 */
export const planEntrance = ({
  command,
  note,
  pieces,
  reduced = false,
}: {
  command: string | null;
  note: boolean;
  pieces: Piece[];
  reduced?: boolean;
}): { steps: Step[]; total: number } => {
  if (reduced) {
    const steps = pieces.flatMap((piece, index): Step[] =>
      isNumber(piece) ? [{ at: 0, duration: COUNT_MS, action: 'count', piece: index }] : [],
    );
    return { steps, total: 0 };
  }

  const steps: Step[] = [];
  let at = 0;
  if (command) {
    const duration = command.length * TYPE_MS;
    steps.push({ at, duration, action: 'command' });
    at += duration + AFTER_COMMAND_MS;
  }
  if (note) {
    steps.push({ at, duration: 0, action: 'note' });
    at += AFTER_NOTE_MS;
  }
  const gap = Math.max(STEP_MIN_MS, Math.min(STEP_MAX_MS, PIECES_MS / Math.max(1, pieces.length)));
  const headline = headlineOf(pieces);
  pieces.forEach((piece, index) => {
    if (piece.kind === 'graphic') {
      steps.push({ at, duration: SCAN_MS, action: 'reveal', piece: index });
    } else if (index === headline) {
      const duration = Math.min(TYPE_MS * piece.text.length, HEADLINE_MAX_MS);
      steps.push({ at, duration, action: 'type', piece: index });
      at += duration + AFTER_HEADLINE_MS;
      return;
    } else if (isNumber(piece)) {
      steps.push({ at, duration: COUNT_MS, action: 'count', piece: index });
    } else {
      steps.push({ at, duration: 0, action: 'show', piece: index });
    }
    at += gap;
  });
  return { steps, total: at };
};

// --- The DOM side ------------------------------------------------------------------------------

const INLINE = new Set(['span', 'b', 'br', 'a']);

const isGraphic = (element: Element) => {
  const tag = element.tagName.toLowerCase();
  return element.getAttribute('role') === 'img' || tag === 'img' || tag === 'svg';
};

const hasOwnText = (element: Element) =>
  [...element.childNodes].some((node) => node.nodeType === 3 && !!node.textContent?.trim());

/**
 * A piece of text: nothing inside it but inline bits, or with text of its own next to whatever
 * else it holds (the name beside its little square in a legend). Text is only ever hidden
 * through the element it sits in, so that element has to be the piece.
 */
const isLeaf = (element: Element) =>
  hasOwnText(element) ||
  [...element.children].every((child) => INLINE.has(child.tagName.toLowerCase()));

/** The pieces of a screen, in reading order (the order of the document). */
export const collectPieces = (root: Element, into: HTMLElement[] = []): HTMLElement[] => {
  if (isGraphic(root) || root.tagName.toLowerCase() === 'button' || isLeaf(root)) {
    // An empty wrapper is not a piece: there is nothing to show.
    if (isGraphic(root) || root.textContent?.trim()) into.push(root as HTMLElement);
    return into;
  }
  for (const child of root.children) collectPieces(child, into);
  return into;
};

const hasBox = (element: Element) => {
  const style = getComputedStyle(element);
  const borders = [
    style.borderTopWidth,
    style.borderRightWidth,
    style.borderBottomWidth,
    style.borderLeftWidth,
  ];
  const background = style.backgroundColor;
  return (
    borders.some((width) => parseFloat(width) > 0) ||
    (!!background && background !== 'transparent' && background !== 'rgba(0, 0, 0, 0)')
  );
};

const easeOutCubic = (progress: number) => 1 - (1 - progress) ** 3;

export type Entrance = {
  /** How long it takes, in milliseconds. */
  total: number;
  /** Puts everything where it is that many milliseconds in. Only ever called going forward. */
  seek: (_elapsed: number) => void;
  /** Leaves the screen as it is once in, whatever was going on. */
  finish: () => void;
};

/**
 * Hides the pieces of the screen in `stage` and returns the entrance that brings them in. The
 * stage holds the command (`data-wrapped-command`, with its `data-wrapped-cursor`), the note
 * (`data-wrapped-note`) and the screen itself (`data-wrapped-body`); the green lines are drawn
 * in `overlay`, which covers the frame.
 */
export const prepareEntrance = (
  stage: HTMLElement,
  overlay: HTMLElement,
  reduced: boolean,
): Entrance => {
  const commandNode = stage.querySelector<HTMLElement>('[data-wrapped-command]');
  const cursorNode = stage.querySelector<HTMLElement>('[data-wrapped-cursor]');
  const noteNode = stage.querySelector<HTMLElement>('[data-wrapped-note]');
  const body = stage.querySelector<HTMLElement>('[data-wrapped-body]');
  const command = commandNode?.textContent ?? null;

  const elements = body ? collectPieces(body) : [];
  const pieces = elements.map((element): Piece => {
    if (isGraphic(element)) return { kind: 'graphic' };
    return {
      kind: 'text',
      text: element.textContent?.trim() ?? '',
      fontSize: parseFloat(getComputedStyle(element).fontSize) || 0,
      plain: element.children.length === 0,
    };
  });
  const { steps, total } = planEntrance({ command, note: !!noteNode, pieces, reduced });

  // Everything that gets undone at the end, whichever way the entrance ends.
  const restore: (() => void)[] = [];
  const hide = (element: HTMLElement) => {
    const before = element.style.opacity;
    element.style.opacity = '0';
    restore.push(() => (element.style.opacity = before));
  };
  const show = (element: HTMLElement) => (element.style.opacity = '');

  // A box with a border or a background comes in with the first thing inside it, never empty.
  const boxes = new Map<number, HTMLElement[]>();
  if (!reduced) {
    const boxed = new Set<Element>();
    elements.forEach((element, index) => {
      hide(element);
      const mine: HTMLElement[] = [];
      for (let up = element.parentElement; up && up !== body; up = up.parentElement) {
        if (boxed.has(up) || !hasBox(up)) continue;
        boxed.add(up);
        hide(up);
        mine.push(up);
      }
      boxes.set(index, mine);
    });
    if (commandNode && command !== null) {
      commandNode.textContent = '';
      restore.push(() => (commandNode.textContent = command));
      if (cursorNode) restore.push(() => (cursorNode.textContent = ''));
    }
    if (noteNode) hide(noteNode);
  }
  const reveal = (index: number) => {
    show(elements[index]);
    boxes.get(index)?.forEach(show);
  };

  // What each step does at `progress` (0 to 1) of its own time; it runs once more at 1.
  const runners = steps.map((step) => {
    const element = step.piece === undefined ? null : elements[step.piece];
    switch (step.action) {
      case 'command':
        return (progress: number) => {
          if (!commandNode || command === null) return;
          commandNode.textContent = command.slice(0, Math.floor(progress * command.length));
          if (cursorNode) cursorNode.textContent = progress < 1 ? CURSOR : '';
        };
      case 'note':
        return () => noteNode && show(noteNode);
      case 'show':
        return () => reveal(step.piece!);
      case 'type': {
        const text = pieces[step.piece!].kind === 'text' ? element!.textContent! : '';
        restore.push(() => (element!.textContent = text));
        // The part still to come keeps its place, unseen, so nothing moves as it is typed.
        const typed = document.createTextNode('');
        const cursor = document.createElement('span');
        cursor.textContent = CURSOR;
        cursor.setAttribute('aria-hidden', 'true');
        // Out of the flow: it takes no room and, unlike an inline block, gives the line no
        // place to break, so a word half typed wraps exactly as it will when whole.
        cursor.style.cssText = 'position:absolute;white-space:nowrap';
        const rest = document.createElement('span');
        rest.style.color = 'transparent';
        let started = false;
        return (progress: number) => {
          if (!started) {
            started = true;
            element!.replaceChildren(typed, cursor, rest);
            reveal(step.piece!);
          }
          if (progress >= 1) {
            element!.textContent = text;
            return;
          }
          const shown = Math.floor(progress * text.length);
          typed.data = text.slice(0, shown);
          rest.textContent = text.slice(shown);
        };
      }
      case 'count': {
        const raw = element!.textContent!.trim();
        const value = parseInt(raw.replace(/\./g, ''), 10);
        const dotted = raw.includes('.');
        const minWidth = element!.style.minWidth;
        restore.push(() => {
          element!.textContent = raw;
          element!.style.minWidth = minWidth;
        });
        // Keeps the room of the final number, so its neighbors don't move while it grows. In
        // characters of its own font (monospace), not pixels: if the window changes design in
        // the meantime the number changes size, and the room with it.
        const width = raw.length;
        let started = false;
        return (progress: number) => {
          if (!started) {
            started = true;
            if (width > 0) element!.style.minWidth = `${width}ch`;
            reveal(step.piece!);
          }
          if (progress >= 1) {
            element!.textContent = raw;
            element!.style.minWidth = minWidth;
            return;
          }
          const current = Math.round(value * easeOutCubic(progress));
          element!.textContent = dotted ? current.toLocaleString('es-AR') : String(current);
        };
      }
      case 'reveal': {
        const clip = element!.style.clipPath;
        let line: HTMLElement | null = null;
        const clear = () => {
          element!.style.clipPath = clip;
          line?.remove();
          line = null;
        };
        restore.push(clear);
        let started = false;
        return (progress: number) => {
          if (!started) {
            started = true;
            reveal(step.piece!);
            line = document.createElement('div');
            line.style.cssText = 'position:absolute;height:2px;background:#04f4be';
            overlay.appendChild(line);
          }
          if (progress >= 1) return clear();
          // The step lasts SCAN_MS; the graphic is fully out at REVEAL_MS of it.
          const unveiled = Math.min(1, (progress * SCAN_MS) / REVEAL_MS);
          element!.style.clipPath = `inset(0 0 ${(1 - unveiled) * 100}% 0)`;
          if (!line) return;
          const frame = overlay.getBoundingClientRect();
          const box = element!.getBoundingClientRect();
          const down = Math.min(1, progress * 2);
          line.style.left = `${box.left - frame.left}px`;
          line.style.width = `${box.width}px`;
          line.style.top = `${box.top - frame.top + box.height * down}px`;
          line.style.opacity = String(progress < 0.5 ? 1 : 2 * (1 - progress));
        };
      }
    }
  });

  const done = steps.map(() => false);
  const seek = (elapsed: number) => {
    steps.forEach((step, index) => {
      if (done[index] || elapsed < step.at) return;
      const progress = step.duration > 0 ? Math.min(1, (elapsed - step.at) / step.duration) : 1;
      runners[index](progress);
      if (progress >= 1) done[index] = true;
    });
  };
  const finish = () => {
    done.fill(true);
    for (const undo of restore.reverse()) undo();
    restore.length = 0;
  };

  return { total, seek, finish };
};
