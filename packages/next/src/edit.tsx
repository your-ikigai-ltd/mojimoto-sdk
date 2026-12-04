'use client';

import { useRouter } from 'next/navigation';
import { MojimotoEdit as EditScript, type MojimotoEditProps as EditScriptProps } from '@mojimoto/react/edit';

export interface MojimotoEditProps extends Pick<EditScriptProps, 'endpoint' | 'project' | 'nonce'> {
  /** Where `createEditHandler` is mounted. */
  route?: string;
}

/**
 * Lets people with a login edit the site from the site. Put it once in your
 * root layout, and mount {@link createEditHandler} at `route`.
 *
 * ```tsx
 * // app/layout.tsx
 * import { MojimotoEdit } from '@mojimoto/next/edit';
 *
 * <MojimotoEdit endpoint={process.env.MOJIMOTO_ENDPOINT!} project="decentenergy" />
 * ```
 */
export function MojimotoEdit({ endpoint, project, nonce, route = '/api/mojimoto/edit' }: MojimotoEditProps) {
  const router = useRouter();

  return (
    <EditScript
      endpoint={endpoint}
      project={project}
      nonce={nonce}
      enter={route}
      exit={route}
      onRefresh={() => router.refresh()}
    />
  );
}
