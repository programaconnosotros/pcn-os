import { Profiler } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { canRecordWrappedVideo, downloadWrappedVideo, WrappedVideoError } from './export-video';
import { useWrappedVideo, WrappedExportMenu } from './wrapped-export-menu';

jest.mock('./export-video', () => ({
  ...jest.requireActual('./export-video'),
  canRecordWrappedVideo: jest.fn(),
  downloadWrappedVideo: jest.fn(),
}));

type Recording = {
  path: string;
  fileName: string;
  progress: (_fraction: number) => void;
  signal: AbortSignal;
  seconds: number | undefined;
  resolve: () => void;
  reject: (_error: unknown) => void;
};

/** Every video asked for, in order: the test says how far each is and how it ends. */
let recordings: Recording[] = [];

beforeEach(() => {
  recordings = [];
  jest.mocked(canRecordWrappedVideo).mockResolvedValue(true);
  jest.mocked(downloadWrappedVideo).mockImplementation(
    (path, fileName, progress, signal, seconds) =>
      new Promise<void>((resolve, reject) => {
        recordings.push({
          path,
          fileName,
          progress: progress!,
          signal: signal!,
          seconds,
          resolve,
          reject,
        });
      }),
  );
});

type MenuProps = { position: number; open: boolean; onOpenChange: (_open: boolean) => void };

/**
 * The menu as the story has it: the story keeps the video, and mounts the menu again with every
 * screen (the `key`).
 */
function Menu({ position, open, onOpenChange }: MenuProps) {
  const video = useWrappedVideo(2026, open, position);
  return (
    <WrappedExportMenu
      key={position}
      year={2026}
      kind="opiniones"
      position={position}
      open={open}
      onOpenChange={onOpenChange}
      video={video}
    />
  );
}

const renderMenu = async (open: boolean, onOpenChange = jest.fn(), position = 7) => {
  const view = render(<Menu position={position} open={open} onOpenChange={onOpenChange} />);
  // The answer about the browser comes right after mounting.
  await act(async () => {});
  // What is not said stays as it was last.
  let now = { position, open };
  const rerender = (next: { open?: boolean; position?: number }) => {
    now = { ...now, ...next };
    view.rerender(<Menu {...now} onOpenChange={onOpenChange} />);
  };
  return { onOpenChange, rerender, unmount: view.unmount };
};

const images = () => screen.getByRole('group', { name: '// imagen' });
const videos = () => screen.getByRole('group', { name: '// video' });
/** The row of a video: its name starts with the format, whatever it shows next to it. */
const videoRow = (format: string) =>
  within(videos()).getByRole('menuitem', { name: new RegExp(`^${format}`) });
/** The buttons that choose how long the videos are. */
const durations = () => within(videos()).getByRole('group', { name: 'duración' });
const duration = (seconds: number) =>
  within(durations()).getByRole('menuitemradio', { name: `${seconds} s` });
const settle = (run: () => void) =>
  act(async () => {
    run();
  });

describe('WrappedExportMenu', () => {
  it('is only the icon, not lit, while it is closed, and asks to be opened when the icon is touched', async () => {
    const { onOpenChange } = await renderMenu(false);
    const icon = screen.getByRole('button', { name: 'Descargar' });
    expect(icon).toHaveAttribute('aria-expanded', 'false');
    expect(icon).not.toHaveClass('text-pcnGreen');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    fireEvent.click(icon);
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it('opens under the icon, lit in green, with the command, then the images and the videos, with the durations, each as a post and a story with its size', async () => {
    await renderMenu(true);
    expect(screen.getByRole('button', { name: 'Descargar' })).toHaveClass('text-pcnGreen');
    const menu = screen.getByRole('menu');
    expect(menu).toHaveClass('border-pcnGreen', 'right-0', 'top-full');
    expect([...menu.children].map((child) => child.textContent)).toEqual([
      '$ wrapped --export',
      '// imagenpost1080×1350story1080×1920',
      '// videoduración5 s10 s15 spost1080×1350story1080×1920',
    ]);
    for (const group of [images(), videos()]) {
      expect(within(group).getAllByRole('menuitem')).toHaveLength(2);
    }
  });

  it('heads each group in the dim green, small, in line with the rows, and rules the videos off', async () => {
    await renderMenu(true);
    for (const title of [screen.getByText('// imagen'), screen.getByText('// video')]) {
      expect(title).toHaveClass('text-[#0a8f73]', 'text-[11px]', 'px-3');
    }
    expect(within(images()).getAllByRole('menuitem')[0]).toHaveClass('px-3');
    expect(videos()).toHaveClass('border-t', 'border-[#262626]');
    expect(images()).not.toHaveClass('border-t');
  });

  it('downloads the image in each format, named after the year, the place and the screen', async () => {
    await renderMenu(true);
    const [post, story] = within(images()).getAllByRole('menuitem');
    expect(post).toHaveAttribute('href', '/wrapped/2026/export/7/post');
    expect(post).toHaveAttribute('download', 'wrapped-2026-07-opiniones-post.png');
    expect(story).toHaveAttribute('href', '/wrapped/2026/export/7/story');
    expect(story).toHaveAttribute('download', 'wrapped-2026-07-opiniones-story.png');
  });

  it('closes when an image is chosen or the icon is touched again', async () => {
    const { onOpenChange } = await renderMenu(true);
    fireEvent.click(screen.getByRole('button', { name: 'Descargar' }));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    onOpenChange.mockClear();
    // jsdom doesn't navigate; the click only has to close the menu.
    const post = within(images()).getAllByRole('menuitem')[0];
    post.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(post);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('has no videos, and no rule, in a browser that cannot encode them', async () => {
    jest.mocked(canRecordWrappedVideo).mockResolvedValue(false);
    await renderMenu(true);
    expect(screen.queryByText('// video')).not.toBeInTheDocument();
    expect(screen.getAllByRole('group')).toHaveLength(1);
    expect(screen.getAllByRole('menuitem')).toHaveLength(2);
    expect(screen.getByRole('menu').querySelector('.border-t')).toBeNull();
  });

  it('has the three durations in the group of the videos only, above its rows, with 15 s chosen: the label is a row like the others and the three buttons are alike, with small centred text', async () => {
    await renderMenu(true);
    const options = within(durations()).getAllByRole('menuitemradio');
    expect(options.map((option) => option.textContent)).toEqual(['5 s', '10 s', '15 s']);
    expect(options.map((option) => option.getAttribute('aria-checked'))).toEqual([
      'false',
      'false',
      'true',
    ]);
    expect(within(videos()).getAllByRole('menuitemradio')).toHaveLength(3);
    expect(within(images()).queryByRole('menuitemradio')).not.toBeInTheDocument();
    // The label is a row like the others, and the buttons run from its text to the other side.
    const label = within(durations()).getByText('duración');
    expect(label).toHaveClass('px-3', 'py-2', 'text-[#e5e5e5]');
    expect(options[0].parentElement).toHaveClass('flex', 'gap-1.5', 'px-3');
    for (const option of options) {
      expect(option).toHaveClass('flex-1', 'basis-0', 'min-h-6', 'text-[11px]', 'justify-center');
    }
    expect(
      durations().compareDocumentPosition(videoRow('post')) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('draws the duration chosen in green and the others dim, lit under the pointer like the rows, and all three with an outline when focused', async () => {
    await renderMenu(true);
    expect(duration(15)).toHaveClass('border-pcnGreen', 'text-pcnGreen', 'bg-pcnGreen/10');
    for (const seconds of [5, 10]) {
      expect(duration(seconds)).toHaveClass(
        'border-[#262626]',
        'text-[#8a8a8a]',
        'hover:bg-pcnGreen/10',
        'hover:text-pcnGreen',
      );
      expect(duration(seconds)).not.toHaveClass('border-pcnGreen');
    }
    for (const seconds of [5, 10, 15]) {
      expect(duration(seconds)).toHaveClass('focus-visible:outline-1');
    }
  });

  it('has no durations in a browser that cannot encode the videos', async () => {
    jest.mocked(canRecordWrappedVideo).mockResolvedValue(false);
    await renderMenu(true);
    expect(screen.queryByRole('menuitemradio')).not.toBeInTheDocument();
    expect(screen.queryByText('duración')).not.toBeInTheDocument();
  });

  it('chooses another duration, drawn in green with the one before dim, without closing the menu or asking for a video', async () => {
    const { onOpenChange } = await renderMenu(true);
    await settle(() => fireEvent.click(duration(5)));
    expect(duration(5)).toHaveAttribute('aria-checked', 'true');
    expect(duration(5)).toHaveClass('border-pcnGreen', 'text-pcnGreen');
    expect(duration(15)).toHaveAttribute('aria-checked', 'false');
    expect(duration(15)).toHaveClass('border-[#262626]', 'text-[#8a8a8a]');
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(recordings).toHaveLength(0);
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('asks for a video of 15 seconds when nothing else is chosen', async () => {
    await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('post')));
    expect(recordings[0].seconds).toBe(15);
  });

  it.each([5, 10, 15])('asks for the video with the %i seconds chosen', async (seconds) => {
    await renderMenu(true);
    await settle(() => fireEvent.click(duration(seconds)));
    await settle(() => fireEvent.click(videoRow('story')));
    expect(recordings).toHaveLength(1);
    expect(recordings[0]).toMatchObject({ path: '/wrapped/2026/export/7/story', seconds });
  });

  it('turns the durations off, dimmed like the rows, while a video is being made: touching one does not change the one chosen, and they are back on when the video is done', async () => {
    await renderMenu(true);
    await settle(() => fireEvent.click(duration(10)));
    await settle(() => fireEvent.click(videoRow('post')));
    for (const seconds of [5, 10, 15]) {
      expect(duration(seconds)).toBeDisabled();
      expect(duration(seconds)).toHaveClass('opacity-40');
      expect(duration(seconds)).not.toHaveClass('hover:bg-pcnGreen/10');
    }
    fireEvent.click(duration(5));
    expect(duration(10)).toHaveAttribute('aria-checked', 'true');
    // Done, they can be chosen again.
    await settle(() => recordings[0].resolve());
    for (const seconds of [5, 10, 15]) {
      expect(duration(seconds)).toBeEnabled();
      expect(duration(seconds)).not.toHaveClass('opacity-40');
    }
  });

  it('keeps the duration chosen when the screen changes, with the menu open or closed, and asks for the video of the new screen with it', async () => {
    const { rerender } = await renderMenu(true);
    await settle(() => fireEvent.click(duration(5)));
    await settle(() => rerender({ position: 8 }));
    expect(duration(5)).toHaveAttribute('aria-checked', 'true');
    await settle(() => rerender({ open: false }));
    await settle(() => rerender({ position: 9 }));
    await settle(() => rerender({ open: true }));
    expect(duration(5)).toHaveAttribute('aria-checked', 'true');
    expect(duration(15)).toHaveAttribute('aria-checked', 'false');
    await settle(() => fireEvent.click(videoRow('post')));
    expect(recordings[0]).toMatchObject({ path: '/wrapped/2026/export/9/post', seconds: 5 });
  });

  it('tries again with the duration chosen by then', async () => {
    await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('post')));
    await settle(() => recordings[0].reject(new WrappedVideoError('Frame 33: 500', true)));
    await settle(() => fireEvent.click(duration(10)));
    await settle(() => fireEvent.click(videoRow('post')));
    expect(recordings.map((recording) => recording.seconds)).toEqual([15, 10]);
  });

  it('asks for the video of the screen in the format chosen, named like the image as an mp4, and stays open', async () => {
    const { onOpenChange } = await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('story')));
    expect(recordings).toHaveLength(1);
    expect(recordings[0]).toMatchObject({
      path: '/wrapped/2026/export/7/story',
      fileName: 'wrapped-2026-07-opiniones-story.mp4',
    });
    // The menu stays open to show how far it is.
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('shows the spinner and the real percentage in place of the size while the video is made', async () => {
    await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('post')));
    const row = videoRow('post');
    expect(row).toHaveClass('text-pcnGreen');
    expect(row).toHaveAttribute('aria-busy', 'true');
    expect(row).toHaveTextContent('post0%');
    expect(row).not.toHaveTextContent('1080×1350');
    const spinner = row.querySelector('svg')!;
    expect(spinner).toHaveClass('animate-spin', 'text-pcnGreen', 'size-3.5');
    expect(spinner.parentElement).toHaveClass('tabular-nums');

    await settle(() => recordings[0].progress(0.376));
    expect(row).toHaveTextContent('post37%');
  });

  it('never lets the percentage go back, and keeps 100 for the whole video', async () => {
    await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('post')));
    await settle(() => recordings[0].progress(0.6));
    await settle(() => recordings[0].progress(0.4));
    expect(videoRow('post')).toHaveTextContent('post60%');
    await settle(() => recordings[0].progress(0.999));
    expect(videoRow('post')).toHaveTextContent('post99%');
    await settle(() => recordings[0].progress(1));
    expect(videoRow('post')).toHaveTextContent('post100%');
  });

  it('is not drawn again by progress that leaves the same whole percentage or a lower one, and is drawn once by the next percentage', async () => {
    const drawn = jest.fn();
    render(
      <Profiler id="menu" onRender={drawn}>
        <Menu position={7} open onOpenChange={jest.fn()} />
      </Profiler>,
    );
    await act(async () => {});
    await settle(() => fireEvent.click(videoRow('post')));
    await settle(() => recordings[0].progress(0.371));
    expect(videoRow('post')).toHaveTextContent('post37%');

    // React may still look once at the first update that changes nothing after one that did.
    await settle(() => recordings[0].progress(0.371));
    // As the still frames do: many steps within one percent, each told on its own.
    drawn.mockClear();
    for (let step = 1; step <= 50; step++) {
      await settle(() => recordings[0].progress(0.371 + step * 0.0001));
    }
    // And one that would take it back.
    await settle(() => recordings[0].progress(0.2));
    expect(drawn).not.toHaveBeenCalled();
    expect(videoRow('post')).toHaveTextContent('post37%');

    // The next percentage is drawn, once.
    await settle(() => recordings[0].progress(0.38));
    expect(drawn).toHaveBeenCalledTimes(1);
    expect(videoRow('post')).toHaveTextContent('post38%');
  });

  it('turns the other video off while one is being made, which cannot be asked for twice either, and leaves the images alone', async () => {
    await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('post')));
    const other = videoRow('story');
    expect(other).toBeDisabled();
    expect(other).toHaveClass('opacity-40');
    expect(other).toHaveTextContent('story1080×1920');
    fireEvent.click(other);
    // The one being made can't be asked for twice either.
    fireEvent.click(videoRow('post'));
    expect(recordings).toHaveLength(1);
    expect(within(images()).getAllByRole('menuitem')[0]).toHaveAttribute('href');
  });

  it('goes back to rest once the video is downloaded', async () => {
    await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('post')));
    await settle(() => recordings[0].resolve());
    expect(videoRow('post')).toHaveTextContent('post1080×1350');
    expect(videoRow('post')).not.toHaveClass('text-pcnGreen');
    expect(videoRow('story')).toBeEnabled();
  });

  it('offers to try again, in red, after a failure that trying again may fix, with the other video free, and asks for the video again when pressed', async () => {
    await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('story')));
    await settle(() => recordings[0].reject(new WrappedVideoError('Frame 33: 500', true)));
    const row = videoRow('story');
    expect(row).toHaveTextContent('storyreintentar');
    expect(row).toBeEnabled();
    const retry = screen.getByText('reintentar');
    expect(retry).toHaveStyle({ color: '#f87171' });
    expect(retry.querySelector('svg')).toHaveClass('lucide-rotate-cw', 'size-3.5');
    expect(row.querySelector('.animate-spin')).toBeNull();
    // The other video can be asked for.
    expect(videoRow('post')).toBeEnabled();

    await settle(() => fireEvent.click(row));
    expect(recordings).toHaveLength(2);
    expect(recordings[1].path).toBe('/wrapped/2026/export/7/story');
    expect(videoRow('story')).toHaveTextContent('story0%');
  });

  it.each([
    ['the browser could not encode', new WrappedVideoError('Encoding: failed', false)],
    ['the route was not found', new WrappedVideoError('Frame 0: 404', false)],
    ['anything unexpected', new Error('boom')],
  ])(
    'says it failed, in red, with nothing to press and the other video free, when %s',
    async (_name, error) => {
      await renderMenu(true);
      await settle(() => fireEvent.click(videoRow('post')));
      await settle(() => recordings[0].reject(error));
      const row = videoRow('post');
      expect(row).toHaveTextContent('postfalló');
      expect(screen.getByText('falló')).toHaveStyle({ color: '#f87171' });
      expect(row.querySelector('svg')).toBeNull();
      expect(screen.queryByText('reintentar')).not.toBeInTheDocument();
      expect(row).toBeDisabled();
      fireEvent.click(row);
      expect(recordings).toHaveLength(1);
      expect(videoRow('story')).toBeEnabled();
    },
  );

  it('shows a failure only on the screen it was of, and forgets it only when the menu is closed there', async () => {
    const { rerender } = await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('post')));
    await settle(() => recordings[0].reject(new WrappedVideoError('Frame 33: 500', true)));
    await settle(() => rerender({ position: 8 }));
    expect(videoRow('post')).toHaveTextContent('post1080×1350');
    // Closed and opened on the other screen, where it is not shown: it is kept.
    await settle(() => rerender({ open: false }));
    await settle(() => rerender({ open: true }));
    expect(videoRow('post')).toHaveTextContent('post1080×1350');
    await settle(() => rerender({ position: 7 }));
    expect(videoRow('post')).toHaveTextContent('postreintentar');
    // Closed on its own screen, where it was shown: gone.
    await settle(() => rerender({ open: false }));
    await settle(() => rerender({ open: true }));
    expect(videoRow('post')).toHaveTextContent('post1080×1350');
  });

  it('keeps making the video with the menu closed, and still shows it when opened again', async () => {
    const { rerender } = await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('post')));
    await settle(() => recordings[0].progress(0.5));
    await settle(() => rerender({ open: false }));
    expect(recordings[0].signal.aborted).toBe(false);
    await settle(() => rerender({ open: true }));
    expect(videoRow('post')).toHaveTextContent('post50%');
  });

  it('keeps making the video when the screen changes with the menu closed: the videos and the durations of every screen are off meanwhile, its row says how far it is, and it is downloaded named after its screen, leaving everything free', async () => {
    const { rerender } = await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('post')));
    await settle(() => recordings[0].progress(0.25));
    await settle(() => rerender({ open: false }));
    // The story moves on: the menu of the next screen is another one.
    await settle(() => rerender({ position: 8 }));
    await settle(() => rerender({ position: 9 }));
    expect(recordings[0].signal.aborted).toBe(false);
    await settle(() => recordings[0].progress(0.6));

    // On another screen its rows are at rest, and off while that video is made.
    await settle(() => rerender({ open: true }));
    expect(videoRow('post')).toHaveTextContent('post1080×1350');
    expect(videoRow('story')).toHaveTextContent('story1080×1920');
    expect(videoRow('post')).toBeDisabled();
    expect(videoRow('story')).toBeDisabled();
    // And so are the durations, for as long as that video is being made.
    for (const seconds of [5, 10, 15]) expect(duration(seconds)).toBeDisabled();
    fireEvent.click(videoRow('story'));
    expect(recordings).toHaveLength(1);
    // The images are not held.
    expect(within(images()).getAllByRole('menuitem')).toHaveLength(2);

    // Back on its screen, the row of its format says how far it is.
    await settle(() => rerender({ position: 7 }));
    expect(videoRow('post')).toHaveTextContent('post60%');
    expect(videoRow('post')).toHaveAttribute('aria-busy', 'true');
    expect(videoRow('story')).toBeDisabled();

    // It ends on yet another screen: named after the one it is of, and everything is at rest.
    await settle(() => rerender({ position: 9 }));
    expect(recordings[0].signal.aborted).toBe(false);
    expect(recordings[0].fileName).toBe('wrapped-2026-07-opiniones-post.mp4');
    await settle(() => recordings[0].resolve());
    expect(videoRow('post')).toBeEnabled();
    expect(videoRow('story')).toBeEnabled();
    await settle(() => fireEvent.click(videoRow('story')));
    expect(recordings).toHaveLength(2);
    expect(recordings[1].path).toBe('/wrapped/2026/export/9/story');
  });

  it('keeps making the video when the screen changes with the menu open: the videos of the other screen are off, and its row says how far it is on the way back', async () => {
    const { rerender } = await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('story')));
    await settle(() => rerender({ position: 8 }));
    expect(recordings[0].signal.aborted).toBe(false);
    expect(videoRow('story')).toBeDisabled();
    await settle(() => rerender({ position: 7 }));
    expect(videoRow('story')).toHaveTextContent('story0%');
  });

  describe.each([
    ['one that trying again may fix', new WrappedVideoError('Frame 33: 500', true), 'reintentar'],
    ['one for good', new WrappedVideoError('Encoding: failed', false), 'falló'],
  ])('a failure, %s', (_name, error, label) => {
    it('with the menu open is shown there, and is gone once that menu is closed', async () => {
      const { rerender } = await renderMenu(true);
      await settle(() => fireEvent.click(videoRow('post')));
      await settle(() => recordings[0].reject(error));
      expect(videoRow('post')).toHaveTextContent(`post${label}`);

      await settle(() => rerender({ open: false }));
      await settle(() => rerender({ open: true }));
      expect(videoRow('post')).toHaveTextContent('post1080×1350');
      expect(videoRow('post')).toBeEnabled();
      expect(videoRow('story')).toBeEnabled();
      await settle(() => fireEvent.click(videoRow('post')));
      expect(recordings).toHaveLength(2);
    });

    it('with the menu closed is shown once when it is opened again, and is gone once that menu is closed', async () => {
      const { rerender } = await renderMenu(true);
      await settle(() => fireEvent.click(videoRow('post')));
      await settle(() => rerender({ open: false }));
      await settle(() => recordings[0].reject(error));

      // Opened again: there it is, once.
      await settle(() => rerender({ open: true }));
      expect(videoRow('post')).toHaveTextContent(`post${label}`);
      expect(screen.getByText(label)).toHaveStyle({ color: '#f87171' });
      // The other video is not held by it.
      expect(videoRow('story')).toBeEnabled();

      // Closed and opened once more: at rest, and it can be asked for.
      await settle(() => rerender({ open: false }));
      await settle(() => rerender({ open: true }));
      expect(videoRow('post')).toHaveTextContent('post1080×1350');
      expect(videoRow('post')).toBeEnabled();
      await settle(() => fireEvent.click(videoRow('post')));
      expect(recordings).toHaveLength(2);
      expect(videoRow('post')).toHaveTextContent('post0%');
    });
  });

  describe.each([
    ['one that trying again may fix', new WrappedVideoError('Frame 33: 500', true), 'reintentar'],
    ['one for good', new WrappedVideoError('Encoding: failed', false), 'falló'],
  ])('a failure, %s, that comes in the same render the menu closes in', (_name, error, label) => {
    /** Lets the failure get from the video to the menu, with nothing drawn yet. */
    const arrive = async () => {
      for (let turn = 0; turn < 5; turn++) await Promise.resolve();
    };

    /** Opened again on that screen it is there, once; closed and opened once more, it is gone. */
    const shownOnce = async (rerender: (_next: { open?: boolean }) => void) => {
      await settle(() => rerender({ open: true }));
      expect(videoRow('post')).toHaveTextContent(`post${label}`);
      expect(screen.getByText(label)).toHaveStyle({ color: '#f87171' });
      await settle(() => rerender({ open: false }));
      await settle(() => rerender({ open: true }));
      expect(videoRow('post')).toHaveTextContent('post1080×1350');
      expect(videoRow('post')).toBeEnabled();
    };

    it('is shown when the menu is opened again, and gone once that one is closed, when the failure comes first and then the closing', async () => {
      const { rerender } = await renderMenu(true);
      await settle(() => fireEvent.click(videoRow('post')));
      await act(async () => {
        recordings[0].reject(error);
        await arrive();
        rerender({ open: false });
      });
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      await shownOnce(rerender);
    });

    it('is shown when the menu is opened again, and gone once that one is closed, when the closing comes first and then the failure', async () => {
      const { rerender } = await renderMenu(true);
      await settle(() => fireEvent.click(videoRow('post')));
      await act(async () => {
        rerender({ open: false });
        recordings[0].reject(error);
        await arrive();
      });
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      await shownOnce(rerender);
    });
  });

  it('lets "reintentar" be pressed when the failure came with the menu closed', async () => {
    const { rerender } = await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('story')));
    await settle(() => rerender({ open: false }));
    await settle(() => recordings[0].reject(new WrappedVideoError('Frame 33: 503', true)));
    await settle(() => rerender({ open: true }));
    const row = videoRow('story');
    expect(row).toHaveTextContent('storyreintentar');
    expect(row).toBeEnabled();
    await settle(() => fireEvent.click(row));
    expect(recordings).toHaveLength(2);
    expect(recordings[1].path).toBe('/wrapped/2026/export/7/story');
    expect(videoRow('story')).toHaveTextContent('story0%');
  });

  it.each([
    ['one that trying again may fix', new WrappedVideoError('Frame 33: 500', true), 'reintentar'],
    ['one for good', new Error('boom'), 'falló'],
  ])(
    'keeps a failure, %s, that came while another screen was shown until the menu is closed on the screen of the video',
    async (_name, error, label) => {
      const { rerender } = await renderMenu(true);
      await settle(() => fireEvent.click(videoRow('post')));
      await settle(() => rerender({ open: false }));
      await settle(() => rerender({ position: 8 }));
      await settle(() => recordings[0].reject(error));

      // The menu is opened on the other screen: nothing is said there and nothing is held.
      await settle(() => rerender({ open: true }));
      expect(videoRow('post')).toHaveTextContent('post1080×1350');
      expect(videoRow('post')).toBeEnabled();
      expect(videoRow('story')).toBeEnabled();
      expect(screen.queryByText(label)).not.toBeInTheDocument();
      // And closed there, more than once: the failure nobody saw is not thrown away.
      await settle(() => rerender({ open: false }));
      await settle(() => rerender({ open: true }));
      await settle(() => rerender({ open: false }));

      // Back on the screen of the video, with the menu still closed, and then opened: there it is.
      await settle(() => rerender({ position: 7 }));
      await settle(() => rerender({ open: true }));
      expect(videoRow('post')).toHaveTextContent(`post${label}`);
      expect(screen.getByText(label)).toHaveStyle({ color: '#f87171' });
      expect(videoRow('story')).toBeEnabled();

      // That menu is closed: now it goes.
      await settle(() => rerender({ open: false }));
      await settle(() => rerender({ open: true }));
      expect(videoRow('post')).toHaveTextContent('post1080×1350');
      expect(videoRow('post')).toBeEnabled();
    },
  );

  it('puts a new video in the place of a failure of another screen', async () => {
    const { rerender } = await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('post')));
    await settle(() => recordings[0].reject(new Error('boom')));
    await settle(() => rerender({ position: 8 }));
    await settle(() => fireEvent.click(videoRow('story')));
    expect(recordings).toHaveLength(2);
    expect(videoRow('story')).toHaveTextContent('story0%');
    await settle(() => recordings[1].resolve());
    await settle(() => rerender({ position: 7 }));
    expect(videoRow('post')).toHaveTextContent('post1080×1350');
    expect(videoRow('post')).toBeEnabled();
  });

  it('never clears the video being made when the menu is closed on its screen', async () => {
    const { rerender } = await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('post')));
    await settle(() => recordings[0].progress(0.4));
    await settle(() => rerender({ open: false }));
    await settle(() => rerender({ open: true }));
    await settle(() => rerender({ open: false }));
    await settle(() => rerender({ open: true }));
    expect(videoRow('post')).toHaveTextContent('post40%');
    expect(recordings[0].signal.aborted).toBe(false);
  });

  it('drops the video being made when the page is left', async () => {
    const { unmount } = await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('post')));
    unmount();
    expect(recordings[0].signal.aborted).toBe(true);
  });
});
