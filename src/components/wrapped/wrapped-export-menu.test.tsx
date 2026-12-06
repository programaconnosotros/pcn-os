import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { canRecordWrappedVideo, downloadWrappedVideo, WrappedVideoError } from './export-video';
import { WrappedExportMenu } from './wrapped-export-menu';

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
  resolve: () => void;
  reject: (_error: unknown) => void;
};

/** Every video asked for, in order: the test says how far each is and how it ends. */
let recordings: Recording[] = [];

beforeEach(() => {
  recordings = [];
  jest.mocked(canRecordWrappedVideo).mockResolvedValue(true);
  jest.mocked(downloadWrappedVideo).mockImplementation(
    (path, fileName, progress, signal) =>
      new Promise<void>((resolve, reject) => {
        recordings.push({ path, fileName, progress: progress!, signal: signal!, resolve, reject });
      }),
  );
});

const renderMenu = async (open: boolean, onOpenChange = jest.fn(), position = 7) => {
  const props = { year: 2026, kind: 'opiniones' as const, onOpenChange };
  const view = render(<WrappedExportMenu {...props} position={position} open={open} />);
  // The answer about the browser comes right after mounting.
  await act(async () => {});
  const rerender = (next: { open?: boolean; position?: number }) =>
    view.rerender(
      <WrappedExportMenu
        {...props}
        position={next.position ?? position}
        open={next.open ?? open}
      />,
    );
  return { onOpenChange, rerender, unmount: view.unmount };
};

const images = () => screen.getByRole('group', { name: '// imagen' });
const videos = () => screen.getByRole('group', { name: '// video' });
/** The row of a video: its name starts with the format, whatever it shows next to it. */
const videoRow = (format: string) =>
  within(videos()).getByRole('menuitem', { name: new RegExp(`^${format}`) });
const settle = (run: () => void) =>
  act(async () => {
    run();
  });

describe('WrappedExportMenu', () => {
  it('is only the icon while it is closed', async () => {
    const { onOpenChange } = await renderMenu(false);
    const icon = screen.getByRole('button', { name: 'Descargar' });
    expect(icon).toHaveAttribute('aria-expanded', 'false');
    expect(icon).not.toHaveClass('text-pcnGreen');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    fireEvent.click(icon);
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it('shows the command, then the images and the videos, each as a post and a story with its size', async () => {
    await renderMenu(true);
    expect(screen.getByRole('button', { name: 'Descargar' })).toHaveClass('text-pcnGreen');
    const menu = screen.getByRole('menu');
    expect(menu).toHaveClass('border-pcnGreen', 'right-0', 'top-full');
    expect([...menu.children].map((child) => child.textContent)).toEqual([
      '$ wrapped --export',
      '// imagenpost1080×1350story1080×1920',
      '// videopost1080×1350story1080×1920',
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

  it('asks for the video of the screen in the format chosen, named like the image as an mp4', async () => {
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

  it('turns the other video off while one is being made, and leaves the images alone', async () => {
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

  it('offers to try again, in red, after a failure that trying again may fix', async () => {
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
  ])('says it failed, in red, with nothing to press, when %s', async (_name, error) => {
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
  });

  it('shows a failure only on the screen it was of, and forgets it when the menu is closed', async () => {
    const { rerender } = await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('post')));
    await settle(() => recordings[0].reject(new WrappedVideoError('Frame 33: 500', true)));
    rerender({ position: 8 });
    expect(videoRow('post')).toHaveTextContent('post1080×1350');
    rerender({ position: 7 });
    expect(videoRow('post')).toHaveTextContent('postreintentar');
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

  it('drops the video being made when the page is left', async () => {
    const { unmount } = await renderMenu(true);
    await settle(() => fireEvent.click(videoRow('post')));
    unmount();
    expect(recordings[0].signal.aborted).toBe(true);
  });
});
