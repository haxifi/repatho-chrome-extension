import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  modules: ['@wxt-dev/module-svelte'],
  manifest: {
    name: 'Repatho',
    short_name: 'Repatho',
    description:
      'Every URL, your destination. Redirect configured source URLs to local or custom targets with hierarchical rules.',
    minimum_chrome_version: '102',
    permissions: ['storage', 'declarativeNetRequestWithHostAccess'],
    optional_host_permissions: ['http://*/*', 'https://*/*'],
    icons: {
      16: 'icons/icon-16.png',
      32: 'icons/icon-32.png',
      48: 'icons/icon-48.png',
      128: 'icons/icon-128.png',
    },
    options_ui: {
      page: 'options.html',
      open_in_tab: true,
    },
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  hooks: {
    // Keep Chrome Web Store marketing images in public/google-store/ out of the runtime extension bundle & ZIP.
    'build:publicAssets': (_wxt, files) => {
      for (let i = files.length - 1; i >= 0; i--) {
        const dest = files[i]?.relativeDest.replace(/\\/g, '/');
        if (dest?.startsWith('google-store/')) {
          files.splice(i, 1);
        }
      }
    },
  },
});
