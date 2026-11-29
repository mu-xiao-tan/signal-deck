import { render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

// 清单在首次加载时读取；静态导入会早于各用例设置的清单。
afterEach(() => {
  vi.doUnmock('../../package.json');
  vi.resetModules();
});

it('prefers the release site when a repository is also configured', async () => {
  vi.doMock('../../package.json', () => ({
    default: {
      name: 'example-app',
      displayName: 'Example App',
      version: '1.4.0',
      homepage: 'https://example.test/releases',
      repository: { url: 'git+https://example.test/example-app.git' },
    },
  }));
  const { AppSidebarFooter } =
    await import('../../client/layouts/components/sidebar-footer.js');
  render(<AppSidebarFooter />);

  const link = screen.getByRole('link', { name: 'Example App v1.4.0' });
  expect(link).toHaveAttribute('href', 'https://example.test/releases');
  expect(within(link).getByText('Example App', { exact: true })).toBeVisible();
  expect(within(link).getByText('v1.4.0', { exact: true })).toBeVisible();
  expect(link.querySelector('.lucide-arrow-up-right')).toBeInTheDocument();
});

it('shows the software and version as plain text without a usable URL', async () => {
  vi.doMock('../../package.json', () => ({
    default: {
      name: 'internal-app',
      version: '1.2.0',
      homepage: 'file:///tmp/releases',
      repository: 'git@example.test:internal-app.git',
    },
  }));
  const { AppSidebarFooter } =
    await import('../../client/layouts/components/sidebar-footer.js');
  const { container } = render(<AppSidebarFooter />);

  expect(screen.getByText('internal-app', { exact: true })).toBeVisible();
  expect(screen.getByText('v1.2.0', { exact: true })).toBeVisible();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  expect(container.querySelector('svg')).not.toBeInTheDocument();
});
