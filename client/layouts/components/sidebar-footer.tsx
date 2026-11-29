import { useTranslation } from '@nocobase/i18n/client';
import { ArrowUpRight } from 'lucide-react';
import type { ReactElement } from 'react';

import { SidebarFooter } from '#components/ui/sidebar';

import manifest from '../../../package.json' with { type: 'json' };

type SoftwareManifest = {
  readonly name: string;
  readonly displayName?: string;
  readonly version: string;
  readonly homepage?: string;
  readonly repository?: string | { readonly url: string };
};

const { name, displayName, version, homepage, repository }: SoftwareManifest =
  manifest;

const defaultSoftwareName = displayName?.trim() || name;
const repositoryUrl =
  typeof repository === 'string' ? repository : repository?.url;
const href = webUrl(homepage)?.href ?? repositoryLink(repositoryUrl);

function webUrl(value: string | undefined): URL | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url
      : undefined;
  } catch {
    return undefined;
  }
}

function repositoryLink(value: string | undefined): string | undefined {
  const url = webUrl(value?.trim().replace(/^git\+/, ''));
  if (!url) return undefined;
  // npm 的 Git 地址可带 .git；页脚跳转到仓库网页。
  url.pathname = url.pathname.replace(/\.git$/, '');
  return url.href;
}

const itemClass =
  'flex min-h-14 min-w-0 items-center justify-between gap-3 rounded-md bg-muted px-3 py-2';

/** 展开侧栏和手机导航共用的当前软件信息。 */
export function AppSidebarFooter(): ReactElement {
  const { t } = useTranslation();
  const softwareName = t('app.title', { defaultValue: defaultSoftwareName });
  const software = (
    <span className='grid min-w-0 gap-1'>
      <span className='truncate text-sm leading-tight font-semibold'>
        {softwareName}
      </span>
      <span className='truncate text-xs leading-tight text-muted-foreground'>
        {`v${version}`}
      </span>
    </span>
  );

  return (
    <SidebarFooter className='shrink-0 px-3 py-2 text-sidebar-foreground'>
      {href ? (
        <a
          aria-label={`${softwareName} v${version}`}
          className={`${itemClass} hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring`}
          href={href}
          rel='noopener noreferrer'
          target='_blank'
        >
          {software}
          <ArrowUpRight
            aria-hidden='true'
            className='size-3.5 shrink-0 text-muted-foreground'
          />
        </a>
      ) : (
        <div className={itemClass}>{software}</div>
      )}
    </SidebarFooter>
  );
}
