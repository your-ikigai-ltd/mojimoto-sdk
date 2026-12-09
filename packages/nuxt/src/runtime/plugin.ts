import { browserEditToken, createClient, EDIT_COOKIE, isEditToken, REFRESH_EVENT } from '@mojimoto/client';
import { createMojimoto } from '@mojimoto/vue';
import { defineNuxtPlugin, refreshNuxtData, useCookie, useRequestEvent, useRuntimeConfig } from '#imports';

/**
 * Creates a Mojimoto client from runtime config and registers it (and the Vue
 * component context) on the Nuxt app. Preview mode is enabled by the module
 * option or a `mojimoto_preview` cookie (set by your preview route). With the
 * `edit` option on, somebody signed in to edit the site gets its drafts.
 */
export default defineNuxtPlugin((nuxtApp) => {
  const config = useRuntimeConfig();
  const settings = config.public.mojimoto as {
    endpoint: string;
    project: string;
    token: string;
    lang?: string;
    preview?: boolean;
    edit?: boolean;
  };

  const previewCookie = useCookie('mojimoto_preview');
  const preview = Boolean(settings.preview) || previewCookie.value === '1';

  const isBrowser = typeof window !== 'undefined';
  const sentEditToken = settings.edit && !isBrowser ? useCookie(EDIT_COOKIE).value : undefined;

  if (isEditToken(sentEditToken)) {
    keepOutOfCaches();
  }

  const client = createClient({
    endpoint: settings.endpoint,
    project: settings.project,
    token: settings.token,
    lang: settings.lang || undefined,
    preview,
    editToken: () => (settings.edit && isBrowser ? browserEditToken() : sentEditToken),
  });

  nuxtApp.vueApp.use(createMojimoto({ client }));

  if (settings.edit && isBrowser) {
    nuxtApp.hook('app:mounted', () => addEditor(settings.endpoint, settings.project));

    window.addEventListener(REFRESH_EVENT, (event) => {
      event.preventDefault();
      refreshNuxtData();
    });
  }

  return {
    provide: { mojimoto: client },
  };
});

/**
 * A page drawn with somebody's drafts, and the marks the editor reads, must
 * never be kept and shown to anyone else.
 */
function keepOutOfCaches(): void {
  const response = useRequestEvent()?.node?.res;

  if (response && !response.headersSent) {
    response.setHeader('Cache-Control', 'private, no-store');
  }
}

function addEditor(endpoint: string, project: string): void {
  const isAddedAlready = document.querySelector('script[data-project][src$="/edit.js"]') !== null;

  if (isAddedAlready) {
    return;
  }

  const script = document.createElement('script');

  script.src = new URL('/edit.js', endpoint).toString();
  script.async = true;
  script.dataset.project = project;

  document.head.appendChild(script);
}
