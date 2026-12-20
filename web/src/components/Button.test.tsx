import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from './Button';

describe('Button', () => {
  it('clicks normally', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Kaydet</Button>);
    await userEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('loading: aria-disabled, keeps focus, ignores clicks and form submit', async () => {
    const onClick = vi.fn(), onSubmit = vi.fn((e: Event) => e.preventDefault());
    render(<form onSubmit={e => onSubmit(e.nativeEvent)}><Button type="submit" loading onClick={onClick}>Gönder</Button></form>);
    const b = screen.getByRole('button', { name: 'Gönder' });
    expect(b).toHaveAttribute('aria-disabled', 'true');
    expect(b).not.toBeDisabled();
    b.focus();
    await userEvent.click(b);
    expect(onClick).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(b).toHaveFocus();
  });

  it('disabled maps to aria-disabled, not the disabled attribute', () => {
    render(<Button disabled>Sil</Button>);
    const b = screen.getByRole('button', { name: 'Sil' });
    expect(b).toHaveAttribute('aria-disabled', 'true');
    expect(b).not.toHaveAttribute('disabled');
  });

  it('variant classes', () => {
    render(<Button variant="danger" size="lg" block>Sil</Button>);
    expect(screen.getByRole('button')).toHaveClass('btn', 'danger', 'lg', 'block');
  });
});
