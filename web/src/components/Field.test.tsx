import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TextInput } from './Field';

describe('Field / TextInput', () => {
  it('labels the control and links the hint', () => {
    render(<TextInput label="Cep telefonu" hint="5 ile başlayan 10 hane." />);
    const input = screen.getByLabelText('Cep telefonu');
    expect(input).toHaveAccessibleDescription('5 ile başlayan 10 hane.');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('error: aria-invalid, aria-errormessage and description', () => {
    render(<TextInput label="Kod" hint="6 rakam." error="Kod 6 rakam olmalı." required />);
    const input = screen.getByLabelText(/Kod/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-required', 'true');
    const err = document.getElementById(input.getAttribute('aria-errormessage')!);
    expect(err).toHaveTextContent('Kod 6 rakam olmalı.');
    expect(input).toHaveAccessibleDescription('6 rakam. Kod 6 rakam olmalı.');
  });

  it('respects a given id', () => {
    render(<TextInput id="x-mail" label="E-posta" />);
    expect(screen.getByLabelText('E-posta')).toHaveAttribute('id', 'x-mail');
  });
});
