import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MediaPicker } from './media-picker';

vi.mock('@/features/admin/actions', () => ({
  startUpload: vi.fn(),
  finishUpload: vi.fn(),
}));

const images = [{ assetId: 'a1', alt: { uk: '', en: 'Ring' }, order: 0 }];

describe('MediaPicker', () => {
  it('shows an alt text error on the input it belongs to', () => {
    render(
      <MediaPicker
        images={images}
        onChange={vi.fn()}
        errors={{ 'images.0.alt.uk': 'alt text is required' }}
      />,
    );

    const alt = screen.getByLabelText('Alt text uk for photo 1');

    expect(alt.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toBe('alt text is required');
    expect(screen.getByLabelText('Alt text en for photo 1').getAttribute('aria-invalid')).toBeNull();
  });
});
