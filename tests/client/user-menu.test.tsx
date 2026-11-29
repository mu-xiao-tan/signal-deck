import { AppThemeProvider } from '../../client/theme/index.js';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { useLocation } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import { UserMenu } from '../../client/layouts/components/user-menu.js';
import { renderAuthenticatedClient } from '../helpers/authenticated-client.js';

// A valid 192 × 192 JPEG matching the avatar update endpoint’s contract.
const avatar =
  'data:image/jpeg;base64,' +
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAKBueIx4ZKCMgoy0qqC+8P//8Nzc8P//////////' +
  '////////////////////////////////////////////////2wBDAaq0tPDS8P//////////' +
  '////////////////////////////////////////////////////////////////////wAAR' +
  'CADAAMADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAP/xAAUEAEAAAAAAAAAAAAA' +
  'AAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAM' +
  'AwEAAhEDEQA/AIgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
  'AAAAAAAAAAAAAA//2Q==';

// jsdom has no media queries; the real account menu includes the theme provider.
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addListener() {},
    removeListener() {},
  }));
});

it('uses CJK name endings in the avatar while retaining the full account name and picture', async () => {
  const view = await renderAuthenticatedClient(
    <AppThemeProvider>
      <UserMenu />
    </AppThemeProvider>,
  );
  const user = userEvent.setup();
  const trigger = screen.getByRole('button', { name: 'Open account menu' });
  await user.tab();
  for (const [name, expected] of [
    ['周建国', '建国'],
    ['欧阳娜娜', '娜娜'],
    ['李雷', '李雷'],
    ['周 建国', '建国'],
    ['Li Lei', 'LL'],
    ['周', '周'],
  ] as const) {
    await act(async () => {
      const response = await view.identity().client.updateUser({ name });
      expect(response.error).toBeNull();
      await view.identity().refresh();
    });
    expect(trigger).toHaveTextContent(expected);
    await user.keyboard('{Enter}');
    expect(
      within(screen.getByRole('menu')).getByText(name, { exact: true }),
    ).toBeVisible();
    await user.keyboard('{Escape}');
  }
  await act(async () => {
    const response = await view.identity().client.updateUser({ name: '' });
    expect(response.error).toBeNull();
    await view.identity().refresh();
  });
  expect(trigger).toHaveTextContent(view.session.user.email[0]!.toUpperCase());
  await act(async () => {
    const response = await view.identity().client.updateUser({ image: avatar });
    expect(response.error).toBeNull();
    await view.identity().refresh();
  });
  expect(trigger.querySelector('img')).toHaveAttribute('src', avatar);
  expect(trigger).not.toHaveTextContent('周');
});

function Location(): ReactElement {
  const { pathname, search } = useLocation();
  return <output aria-label='Location'>{pathname + search}</output>;
}

it('opens personal settings as an overlay from the first account menu entry', async () => {
  await renderAuthenticatedClient(
    <AppThemeProvider>
      <UserMenu />
      <Location />
    </AppThemeProvider>,
    { route: '/orders?status=open' },
  );
  const user = userEvent.setup();
  // The trigger also opens on hover. Open it from the keyboard so no hover timer can close the menu again while the
  // pointer moves from the trigger to the item, which made this test fail under load.
  screen.getByRole('button', { name: 'Open account menu' }).focus();
  await user.keyboard('{Enter}');
  const [first] = within(await screen.findByRole('menu')).getAllByRole(
    'menuitem',
  );
  expect(first).toHaveTextContent('Personal settings');
  await user.click(first!);
  await waitFor(() =>
    expect(screen.getByRole('status', { name: 'Location' })).toHaveTextContent(
      /^\/orders\?status=open&personalSettings=$/u,
    ),
  );
});
