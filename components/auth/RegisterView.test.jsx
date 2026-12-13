import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRegister } from '@/hooks/useRegister';
import { useResendVerification } from '@/hooks/useEmailVerification';
import { useLoginMemoryStore } from '@/stores/loginMemoryStore';
import { RegisterView } from './RegisterView';

vi.mock('@/hooks/useRegister', () => ({ useRegister: vi.fn() }));
vi.mock('@/hooks/useEmailVerification', () => ({ useResendVerification: vi.fn() }));

async function fillAndSubmit() {
  await userEvent.type(screen.getByLabelText('First name'), 'Jane');
  await userEvent.type(screen.getByLabelText('Last name'), 'Doe');
  await userEvent.type(screen.getByLabelText('Email'), 'jane@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'secret123');
  await userEvent.click(screen.getByRole('button', { name: 'Create Account' }));
}

describe('RegisterView', () => {
  const resend = vi.fn();

  beforeEach(() => {
    resend.mockClear();
    useLoginMemoryStore.setState({ lastEmail: null, lastMethod: null });
    useResendVerification.mockReturnValue({ mutate: resend, isPending: false, isSuccess: false, isError: false });
  });

  it('shows validation errors for empty fields', async () => {
    useRegister.mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
    render(<RegisterView />);
    await userEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    expect(await screen.findByText('First name is required')).toBeInTheDocument();
    expect(screen.getByText('Last name is required')).toBeInTheDocument();
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
  });

  it('registers, then asks the visitor to confirm their email instead of signing them in', async () => {
    const registerMutateAsync = vi.fn().mockResolvedValue({ verificationRequired: true });
    useRegister.mockReturnValue({ mutateAsync: registerMutateAsync, isPending: false });
    render(<RegisterView />);
    await fillAndSubmit();

    expect(registerMutateAsync).toHaveBeenCalledWith({
      name: 'Jane',
      surname: 'Doe',
      email: 'jane@example.com',
      password: 'secret123',
    });
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(screen.getByText(/confirmation link to jane@example.com/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to log in' })).toHaveAttribute('href', '/login');
  });

  it('remembers the email so the login form is prefilled after confirming', async () => {
    useRegister.mockReturnValue({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false });
    render(<RegisterView />);
    await fillAndSubmit();
    await screen.findByRole('heading', { name: 'Check your email' });
    expect(useLoginMemoryStore.getState()).toMatchObject({ lastEmail: 'jane@example.com', lastMethod: 'password' });
  });

  it('can send the confirmation email again', async () => {
    useRegister.mockReturnValue({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false });
    render(<RegisterView />);
    await fillAndSubmit();
    await userEvent.click(await screen.findByRole('button', { name: 'send it again' }));
    expect(resend).toHaveBeenCalledWith('jane@example.com');
  });

  it('shows the server error message when registration fails', async () => {
    useRegister.mockReturnValue({
      mutateAsync: vi.fn().mockRejectedValue({ response: { data: { message: 'An account with this email already exists.' } } }),
      isPending: false,
    });
    render(<RegisterView />);
    await fillAndSubmit();
    expect(await screen.findByText('An account with this email already exists.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Check your email' })).not.toBeInTheDocument();
  });
});
