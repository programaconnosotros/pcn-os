import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExpandableText } from './expandable-text';

const setHeights = (scrollHeight: number, clientHeight: number) => {
  jest.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(scrollHeight);
  jest.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(clientHeight);
};

describe('ExpandableText', () => {
  afterEach(() => jest.restoreAllMocks());

  it('shows no button when the text fits', () => {
    setHeights(40, 40);
    render(<ExpandableText text="Corto" />);

    expect(screen.getByText('Corto')).toHaveClass('line-clamp-3');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('unfolds and folds a text that is cut, without clicking what is behind it', async () => {
    setHeights(120, 40);
    const onCardClick = jest.fn();
    const user = userEvent.setup();
    render(
      <div onClick={onCardClick}>
        <ExpandableText text="Un resumen largo" lines={2} />
      </div>,
    );

    const text = screen.getByText('Un resumen largo');
    expect(text).toHaveClass('line-clamp-2');
    await user.click(screen.getByRole('button', { name: '[ver más]' }));
    expect(text).not.toHaveClass('line-clamp-2');
    expect(screen.getByRole('button', { name: '[ver menos]' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(onCardClick).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '[ver menos]' }));
    expect(text).toHaveClass('line-clamp-2');
  });
});
