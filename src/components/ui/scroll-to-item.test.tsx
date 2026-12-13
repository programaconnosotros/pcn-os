import { act, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { ScrollToItem } from './scroll-to-item';

const scrollIntoView = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  jest.useRealTimers();
  window.history.replaceState(null, '', '/');
});

const List = ({ late = false }: { late?: boolean }) => {
  // Like a tab that switches on load: the item shows up a render after mount.
  const [shown, setShown] = useState(!late);
  useEffect(() => setShown(true), []);
  return (
    <>
      <ScrollToItem />
      <div id="item-a">A</div>
      {shown && <div id="item-b">B</div>}
    </>
  );
};

describe('ScrollToItem', () => {
  it('scrolls to the item the page was opened on and lights it up for a moment', () => {
    window.history.replaceState(null, '', '/videos?item=b');
    render(<List late />);
    act(() => jest.advanceTimersByTime(50));

    const item = screen.getByText('B');
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(item);
    expect(item).toHaveAttribute('data-item-focus');

    // A child's animation ending doesn't cut the highlight short; its own does.
    const child = document.createElement('span');
    item.append(child);
    fireEvent.animationEnd(child);
    expect(item).toHaveAttribute('data-item-focus');
    fireEvent.animationEnd(item);
    expect(item).not.toHaveAttribute('data-item-focus');
  });

  it('skips copies hidden in an inactive tab for the one the reader can see', () => {
    window.history.replaceState(null, '', '/lectura?item=b');
    render(
      <>
        <ScrollToItem />
        <div data-state="inactive">
          <div id="item-b">artículo</div>
        </div>
        <div data-state="active">
          <div id="item-b">libro</div>
        </div>
      </>,
    );
    act(() => jest.advanceTimersByTime(50));

    expect(scrollIntoView.mock.contexts[0]).toBe(screen.getByText('libro'));
  });

  it('leaves the page alone without an item, or when the item is not there', () => {
    render(<List />);
    act(() => jest.advanceTimersByTime(50));
    expect(scrollIntoView).not.toHaveBeenCalled();

    window.history.replaceState(null, '', '/videos?item=gone');
    render(<List />);
    act(() => jest.advanceTimersByTime(4000));
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
