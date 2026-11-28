import { resolveAssetUrl } from '@nocobase/app-client';
import type { ReactElement } from 'react';

/** 字标是固定的中英双语组合；替代文字跟随当前界面语言。 */
export function SignalDeckLogo({
  alt,
}: {
  readonly alt: string;
}): ReactElement {
  return (
    <img
      src={resolveAssetUrl('/assets/signal-deck-lockup.svg')}
      alt={alt}
      width={112}
      height={38}
      className='h-auto max-w-full scheme-light dark:scheme-dark'
    />
  );
}
