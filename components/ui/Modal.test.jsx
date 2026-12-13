import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Modal } from './Modal';

describe('Modal', () => {
  it('renders the title and children when open', () => {
    render(
      <Modal open title="Confirm" onOpenChange={() => {}}>
        <p>Are you sure?</p>
      </Modal>
    );
    expect(screen.getByText('Confirm')).toBeInTheDocument();
    expect(screen.getByText('Are you sure?')).toBeInTheDocument();
  });

  it('does not render content when closed', () => {
    render(
      <Modal open={false} title="Confirm" onOpenChange={() => {}}>
        <p>Are you sure?</p>
      </Modal>
    );
    expect(screen.queryByText('Are you sure?')).not.toBeInTheDocument();
  });

  it('has a visible close button', async () => {
    const onOpenChange = vi.fn();
    render(
      <Modal open title="Confirm" onOpenChange={onOpenChange}>
        <p>Are you sure?</p>
      </Modal>
    );
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
