import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CheckBadge, MeasurementBadge } from './badges';

const t = (k: string) => k;

describe('hoist badges', () => {
  it('CheckBadge shows pass, fail and no-data states', () => {
    const { rerender } = render(<CheckBadge passed={true} t={t} />);
    expect(screen.getByText('hoist.pass')).toBeTruthy();
    rerender(<CheckBadge passed={false} t={t} />);
    expect(screen.getByText('hoist.fail')).toBeTruthy();
    rerender(<CheckBadge passed={null} t={t} />);
    expect(screen.getByText('hoist.noData')).toBeTruthy();
  });

  it('MeasurementBadge shows no-data when empty and the value with unit otherwise', () => {
    const { rerender } = render(<MeasurementBadge value={null} unit="mm" t={t} />);
    expect(screen.getByText('hoist.noData')).toBeTruthy();
    rerender(<MeasurementBadge value={12.5} unit="mm" t={t} />);
    expect(screen.getByText(/12\.5/)).toBeTruthy();
  });
});
