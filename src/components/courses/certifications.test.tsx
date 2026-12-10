import { render, screen, within } from '@testing-library/react';
import { certificationAreas, certifications } from '@/data/certifications';
import { Certifications } from './certifications';

describe('Certifications', () => {
  it('groups the certifications by area', () => {
    render(<Certifications />);
    expect(
      screen.getByRole('heading', { name: /certificaciones recomendadas/ }),
    ).toBeInTheDocument();
    for (const area of certificationAreas) {
      const count = certifications.filter((certification) => certification.area === area).length;
      expect(
        screen.getByRole('heading', { level: 3, name: `# ${area} (${count})` }),
      ).toBeInTheDocument();
    }
  });

  it('tells how to sit each exam, how to prepare and where to book it', () => {
    render(<Certifications />);
    const cka = screen.getByText('Certified Kubernetes Administrator (CKA)').closest('details')!;
    expect(within(cka).getByText('2 años')).toBeInTheDocument();
    expect(within(cka).getByRole('link', { name: /killer\.sh/ })).toHaveAttribute(
      'href',
      'https://killer.sh/',
    );
    expect(within(cka).getByRole('link', { name: /página oficial/ })).toHaveAttribute(
      'href',
      'https://training.linuxfoundation.org/certification/certified-kubernetes-administrator-cka/',
    );
  });

  it('lists the steps to sit any certification', () => {
    render(<Certifications />);
    expect(screen.getByText('cómo rendir una certificación')).toBeInTheDocument();
    expect(screen.getByText(/01 elegí una/)).toBeInTheDocument();
  });
});
