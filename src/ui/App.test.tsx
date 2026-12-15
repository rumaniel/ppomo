import { render, screen } from '@testing-library/preact';
import { expect, test } from 'vitest';
import { App } from './App';

test('shows the app name', () => {
  render(<App />);
  expect(screen.getByText('뽀모도로 타이머')).toBeTruthy();
});
