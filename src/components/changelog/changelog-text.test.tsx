import { render, screen } from '@testing-library/react';
import { ChangelogText, tokenize } from './changelog-text';

describe('tokenize', () => {
  it('splits out code in backticks and site routes', () => {
    expect(tokenize('Arriba de /feed, con `j` y `k`. Ver /conversaciones/opiniones.')).toEqual([
      { kind: 'text', value: 'Arriba de ' },
      { kind: 'route', value: '/feed' },
      { kind: 'text', value: ', con ' },
      { kind: 'code', value: 'j' },
      { kind: 'text', value: ' y ' },
      { kind: 'code', value: 'k' },
      { kind: 'text', value: '. Ver ' },
      { kind: 'route', value: '/conversaciones/opiniones' },
      { kind: 'text', value: '.' },
    ]);
  });

  it('leaves slashes that are not routes as text', () => {
    expect(tokenize('y/o, 24/7 y una barra / suelta')).toEqual([
      { kind: 'text', value: 'y/o, 24/7 y una barra / suelta' },
    ]);
  });

  it('finds a route in parentheses or at the start', () => {
    expect(tokenize('/eventos (en /galeria)').map(({ kind }) => kind)).toEqual([
      'route',
      'text',
      'route',
      'text',
    ]);
  });
});

describe('ChangelogText', () => {
  it('renders code as code and routes as links', () => {
    render(
      <p>
        <ChangelogText text="Usá `upload_file` desde /admin/redes." />
      </p>,
    );
    expect(screen.getByText('upload_file').closest('code')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '/admin/redes' })).toHaveAttribute(
      'href',
      '/admin/redes',
    );
  });
});
