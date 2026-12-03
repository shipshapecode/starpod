import { render, screen } from '@testing-library/preact';
import { describe, expect, it } from 'vitest';
import ContactForm from 'starpod/src/components/ContactForm';

describe('ContactForm', () => {
  it('offers people only the name, email and message fields', () => {
    const { container } = render(<ContactForm />);

    const fields = screen
      .getAllByRole('textbox')
      .map((el) => el.getAttribute('name'));
    expect(fields).toEqual(['name', 'email', 'message']);

    const tabbable = [
      ...container.querySelectorAll('input, textarea, button')
    ].filter((el) => el.getAttribute('tabindex') !== '-1');
    expect(tabbable.map((el) => el.getAttribute('name') ?? 'submit')).toEqual([
      'name',
      'email',
      'message',
      'submit'
    ]);
  });
});
