import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RichTextField } from './rich-text-field';

describe('RichTextField', () => {
  it('shows the error its parent passed on the editor', () => {
    render(
      <RichTextField
        label="Description uk"
        onChange={vi.fn()}
        errors={{ 'description.uk': 'Invalid input' }}
        path="description.uk"
      />,
    );

    const editor = screen.getByLabelText('Description uk');

    expect(editor.getAttribute('aria-invalid')).toBe('true');
    expect(editor.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
  });
});
