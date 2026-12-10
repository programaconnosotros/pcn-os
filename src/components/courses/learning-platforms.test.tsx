import { render, screen } from '@testing-library/react';
import { learningPlatforms } from '@/data/recommended-courses';
import { LearningPlatforms } from './learning-platforms';

describe('LearningPlatforms', () => {
  it("recommends O'Reilly Learning, linking to it", () => {
    render(<LearningPlatforms />);
    expect(screen.getByRole('link', { name: /O'Reilly Learning/ })).toHaveAttribute(
      'href',
      'https://www.oreilly.com/online-learning/',
    );
    expect(screen.getByText('labs interactivos')).toBeInTheDocument();
  });

  it('shows every platform with its logo', () => {
    render(<LearningPlatforms />);
    const links = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(links).toEqual(
      expect.arrayContaining([
        'https://platzi.com/',
        'https://codely.com/',
        'https://ed.team/',
        'https://www.algoexpert.io/',
        'https://www.systemsexpert.io/',
      ]),
    );
    for (const platform of learningPlatforms) {
      expect(screen.getByRole('img', { name: `logo de ${platform.name}` })).toBeInTheDocument();
    }
  });
});
