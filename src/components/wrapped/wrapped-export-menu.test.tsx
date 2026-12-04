import { fireEvent, render, screen } from '@testing-library/react';
import { WrappedExportMenu } from './wrapped-export-menu';

const renderMenu = (open: boolean, onOpenChange = jest.fn()) => {
  render(
    <WrappedExportMenu
      year={2026}
      position={7}
      kind="opiniones"
      open={open}
      onOpenChange={onOpenChange}
    />,
  );
  return onOpenChange;
};

describe('WrappedExportMenu', () => {
  it('is only the icon while it is closed', () => {
    const onOpenChange = renderMenu(false);
    const icon = screen.getByRole('button', { name: 'Descargar imagen' });
    expect(icon).toHaveAttribute('aria-expanded', 'false');
    expect(icon).not.toHaveClass('text-pcnGreen');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    fireEvent.click(icon);
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it('shows the command and the two formats with their sizes', () => {
    renderMenu(true);
    expect(screen.getByRole('button', { name: 'Descargar imagen' })).toHaveClass('text-pcnGreen');
    expect(screen.getByRole('menu')).toHaveClass('border-pcnGreen', 'right-0', 'top-full');
    expect(screen.getByText('$ wrapped --export')).toBeInTheDocument();
    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual(['post1080×1350', 'story1080×1920']);
  });

  it('downloads the screen in each format, named after the year, the place and the screen', () => {
    renderMenu(true);
    const [post, story] = screen.getAllByRole('menuitem');
    expect(post).toHaveAttribute('href', '/wrapped/2026/export/7/post');
    expect(post).toHaveAttribute('download', 'wrapped-2026-07-opiniones-post.png');
    expect(story).toHaveAttribute('href', '/wrapped/2026/export/7/story');
    expect(story).toHaveAttribute('download', 'wrapped-2026-07-opiniones-story.png');
  });

  it('closes when a format is chosen or the icon is touched again', () => {
    const onOpenChange = renderMenu(true);
    fireEvent.click(screen.getByRole('button', { name: 'Descargar imagen' }));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    onOpenChange.mockClear();
    // jsdom doesn't navigate; the click only has to close the menu.
    screen.getAllByRole('menuitem')[0].addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(screen.getAllByRole('menuitem')[0]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
