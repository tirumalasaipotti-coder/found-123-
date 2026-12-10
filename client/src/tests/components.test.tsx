import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { MatchBadge, StatusBadge } from '../components/StatusBadge';
import { SessionProvider } from '../context/SessionContext';
import { DashboardPage } from '../pages/DashboardPage';

describe('UI Components & Direct Dashboard Access', () => {
  it('renders StatusBadge with status text', () => {
    render(<StatusBadge status="Verification Pending" />);
    expect(screen.getByText('Verification Pending')).toBeTruthy();
  });

  it('renders MatchBadge with score and label', () => {
    render(<MatchBadge label="High Potential Match" score={88} />);
    expect(screen.getByText('88%')).toBeTruthy();
    expect(screen.getByText('High Potential Match')).toBeTruthy();
  });

  it('renders DashboardPage directly without login/registration UI', () => {
    render(
      <SessionProvider>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </SessionProvider>
    );
    expect(screen.getByText(/Report Lost Item/i)).toBeTruthy();
    expect(screen.getByText(/Report Found Item/i)).toBeTruthy();
    expect(screen.queryByText(/Login/i)).toBeNull();
    expect(screen.queryByText(/Register/i)).toBeNull();
  });
});
