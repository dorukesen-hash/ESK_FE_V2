import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useVerifyEmail } from '@/hooks/useEmailVerification';
import { VerifyEmailView } from './VerifyEmailView';

vi.mock('@/hooks/useEmailVerification', () => ({ useVerifyEmail: vi.fn() }));

describe('VerifyEmailView', () => {
  it('confirms the address with the token from the link', () => {
    useVerifyEmail.mockReturnValue({ isPending: false, isError: false });
    render(<VerifyEmailView token="abc" />);
    expect(useVerifyEmail).toHaveBeenCalledWith('abc');
    expect(screen.getByRole('status')).toHaveTextContent('Email confirmed');
    expect(screen.getByRole('link', { name: 'Go to log in' })).toHaveAttribute('href', '/login');
  });

  it('explains a bad or expired link', () => {
    useVerifyEmail.mockReturnValue({ isPending: false, isError: true });
    render(<VerifyEmailView token="abc" />);
    expect(screen.getByRole('status')).toHaveTextContent('This link is invalid or has expired');
  });

  it('shows progress while the request is in flight', () => {
    useVerifyEmail.mockReturnValue({ isPending: true, isError: false });
    render(<VerifyEmailView token="abc" />);
    expect(screen.getByRole('status')).toHaveTextContent('Confirming your email…');
    expect(screen.queryByRole('link', { name: 'Go to log in' })).not.toBeInTheDocument();
  });
});
