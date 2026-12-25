import { test, expect, chromium, type BrowserContext } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const EXTENSION_PATH = path.resolve(process.cwd(), '.output/chrome-mv3');
const SCREENSHOTS_DIR = path.resolve(process.cwd(), 'docs/images');
const UPDATE_SCREENSHOTS = process.env.UPDATE_SCREENSHOTS === '1';

interface TestServer {
  server: http.Server;
  port: number;
  baseUrl: string;
  requests: string[];
}

async function startTestServer(label: string): Promise<TestServer> {
  const requests: string[] = [];
  const server = http.createServer((req, res) => {
    const reqUrl = req.url ?? '/';
    requests.push(reqUrl);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(
      `<!doctype html><html><head><title>${label}</title></head><body><h1 id="server-label">${label}</h1><pre id="req-url">${reqUrl}</pre></body></html>`,
    );
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to bind test HTTP server');
  }
  return {
    server,
    port: address.port,
    baseUrl: `http://127.0.0.1:${address.port}`,
    requests,
  };
}

async function stopTestServer(testServer: TestServer): Promise<void> {
  await new Promise<void>((resolve) => testServer.server.close(() => resolve()));
}

async function launchExtensionContext(userDataDir: string): Promise<{
  context: BrowserContext;
  extensionId: string;
}> {
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: true,
    args: [
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`,
    ],
  });

  let [serviceWorker] = context.serviceWorkers();
  if (!serviceWorker) {
    serviceWorker = await context.waitForEvent('serviceworker', { timeout: 15_000 });
  }
  const extensionId = new URL(serviceWorker.url()).host;
  return { context, extensionId };
}

/**
 * Grants specific host permissions to the extension via Chrome's built-in chrome://extensions
 * page so chrome.declarativeNetRequest executes real main_frame redirects in E2E tests.
 */
async function grantHostPermissionsViaChromeExtensions(
  context: BrowserContext,
  extensionId: string,
  originPatterns: string[],
): Promise<void> {
  const page = await context.newPage();
  await page.goto(`chrome://extensions/?id=${extensionId}`);
  const result = await page.evaluate(
    async ({ id, patterns }) => {
      const devPrivate = (
        chrome as unknown as {
          developerPrivate?: {
            addHostPermission?: (
              extensionId: string,
              host: string,
            ) => Promise<void>;
          };
        }
      ).developerPrivate;
      if (!devPrivate?.addHostPermission) return false;
      for (const pattern of patterns) {
        await devPrivate.addHostPermission(id, pattern);
      }
      return true;
    },
    { id: extensionId, patterns: originPatterns },
  );
  await page.close();
  expect(result).toBe(true);
}

test.describe('Repatho E2E', () => {
  test('full lifecycle: Svelte 5 UI, real DNR redirects, query/path/hash preservation, loop prevention, import/export, permissions, restart persistence, and permission denial', async () => {
    if (!fs.existsSync(path.join(EXTENSION_PATH, 'manifest.json'))) {
      throw new Error(`Built extension not found at ${EXTENSION_PATH}. Run "npm run build" first.`);
    }

    if (UPDATE_SCREENSHOTS) {
      fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
    }

    const sourceServer = await startTestServer('SOURCE_SERVER');
    const targetServer = await startTestServer('TARGET_SERVER');
    const sourceOrigin = `http://localhost:${sourceServer.port}`;
    const targetOrigin = `http://127.0.0.1:${targetServer.port}`;

    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'repatho-e2e-'));
    let activeContext: BrowserContext | null = null;

    try {
      // 1. Launch extension and verify installation & Repatho branding
      let { context, extensionId } = await launchExtensionContext(userDataDir);
      activeContext = context;

      const popupPage = await context.newPage();
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await expect(popupPage).toHaveTitle('Repatho');
      await expect(popupPage.locator('html')).toHaveAttribute('data-theme', 'dark');
      await expect(popupPage.getByText('Repatho', { exact: true })).toBeVisible();
      await expect(popupPage.getByText('Every URL, your destination.')).toBeVisible();
      await expect(popupPage.getByTestId('popup-status-badge')).toHaveText('Active');
      await expect(popupPage.getByTestId('popup-active-rule-count')).toHaveText('0');
      await popupPage.close();

      // Open Options Page and verify initial Dark theme, sidebar width (+>=10%), toolbar order, GitHub link, and PayPal button
      const optionsPage = await context.newPage();
      await optionsPage.setViewportSize({ width: 1280, height: 840 });
      await optionsPage.goto(`chrome-extension://${extensionId}/options.html`);
      await expect(optionsPage).toHaveTitle('Repatho — Configuration');
      await expect(optionsPage.locator('html')).toHaveAttribute('data-theme', 'dark');
      await expect(optionsPage.getByTestId('options-active-rule-count')).toContainText('0 active rule');
      await expect(optionsPage.getByRole('alert')).toHaveCount(0);

      const sidebarBox = await optionsPage.getByTestId('rule-hierarchy-sidebar').boundingBox();
      expect(sidebarBox).not.toBeNull();
      expect(sidebarBox!.width).toBeGreaterThanOrEqual(388); // >=10% wider than original 352px

      const themeToggleBtn = optionsPage.getByTestId('theme-toggle-btn');
      await expect(themeToggleBtn).toHaveAttribute('aria-label', 'Switch to Light Mode');

      const githubBtn = optionsPage.getByTestId('github-repo-btn');
      await expect(githubBtn).toHaveAttribute(
        'href',
        'https://github.com/haxifi/repatho-chrome-extension',
      );
      await expect(githubBtn).toHaveAttribute('target', '_blank');
      await expect(githubBtn).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(githubBtn).toHaveAttribute('aria-label', 'View Repatho on GitHub');
      await expect(githubBtn).toHaveAttribute('data-tooltip', 'View on GitHub');

      const paypalBtn = optionsPage.getByTestId('paypal-donate-btn');
      await expect(paypalBtn).toHaveAttribute(
        'href',
        'https://www.paypal.com/donate/?hosted_button_id=ZA5GELKLCPQ86',
      );
      await expect(paypalBtn).toHaveAttribute('target', '_blank');
      await expect(paypalBtn).toHaveAttribute('data-tooltip', 'Support Repatho');

      const importExportBox = await optionsPage.getByTestId('open-import-export-btn').boundingBox();
      const themeBox = await themeToggleBtn.boundingBox();
      const githubBox = await githubBtn.boundingBox();
      const paypalBox = await paypalBtn.boundingBox();
      expect(importExportBox).not.toBeNull();
      expect(themeBox).not.toBeNull();
      expect(githubBox).not.toBeNull();
      expect(paypalBox).not.toBeNull();
      expect(importExportBox!.x).toBeLessThan(themeBox!.x);
      expect(themeBox!.x).toBeLessThan(githubBox!.x);
      expect(githubBox!.x).toBeLessThan(paypalBox!.x);
      expect(githubBox!.y).toBeCloseTo(paypalBox!.y, 0);
      expect(githubBox!.height).toBeCloseTo(paypalBox!.height, 0);

      // Verify keyboard focus moves from Theme Toggle to GitHub button to PayPal button
      await themeToggleBtn.focus();
      await optionsPage.keyboard.press('Tab');
      await expect(githubBtn).toBeFocused();
      await optionsPage.keyboard.press('Tab');
      await expect(paypalBtn).toBeFocused();

      await expect(optionsPage.getByTestId('new-group-btn')).toHaveCSS(
        'background-color',
        'rgb(0, 120, 212)',
      );

      // 2. Create Group -> Category -> Site and verify Permission Denial behavior
      await optionsPage.getByTestId('new-group-btn').click();
      await optionsPage.locator('#entity-name-input').fill('Enterprise');
      await optionsPage.getByRole('button', { name: 'Save' }).click();

      const addCatBtn = optionsPage.locator('[data-testid^="add-category-"]').first();
      await addCatBtn.click();
      await optionsPage.locator('#entity-name-input').fill('DEV');
      await optionsPage.getByRole('button', { name: 'Save' }).click();

      const addSiteBtn = optionsPage.locator('[data-testid^="add-site-"]').first();
      await addSiteBtn.click();

      // Simulate user denying chrome.permissions.request prompt in Options
      await optionsPage.evaluate(() => {
        const orig = chrome.permissions.request.bind(chrome.permissions);
        (window as unknown as Record<string, unknown>).__origPermReq = orig;
        chrome.permissions.request = (async () => false) as typeof chrome.permissions.request;
      });

      await optionsPage.getByTestId('site-name-input').fill('Portal DEV');
      await optionsPage.getByTestId('source-url-input').fill(sourceOrigin);
      await optionsPage.getByTestId('target-url-input').fill(targetOrigin);
      await optionsPage.getByTestId('path-prefix-input').fill('/app');

      // Click + Add Mapping twice while empty to ensure unique keyed rows never crash Svelte rendering
      await optionsPage.getByTestId('add-query-mapping-btn').click();
      await optionsPage.getByTestId('add-query-mapping-btn').click();
      await expect(optionsPage.getByTestId('mapping-key-0')).toBeVisible();
      await expect(optionsPage.getByTestId('mapping-key-1')).toBeVisible();
      await optionsPage.getByTestId('mapping-key-0').fill('environment');
      await optionsPage.getByTestId('mapping-value-0').fill('local');
      await optionsPage.getByTestId('mapping-key-1').fill('missingKey');
      await optionsPage.getByTestId('mapping-value-1').fill('should-not-be-added');

      await optionsPage.getByTestId('removal-key-input').fill('utm_source');
      await optionsPage.getByTestId('add-removal-btn').click();

      await optionsPage.getByTestId('save-site-btn').click();
      await expect(optionsPage.getByTestId('status-notice')).toContainText(
        'Host permission was denied',
      );
      await expect(optionsPage.getByTestId('options-active-rule-count')).toContainText(
        '0 active rule',
      );

      // Verify navigating to sourceOrigin does NOT redirect when permission was denied
      const navPage = await context.newPage();
      await navPage.goto(`${sourceOrigin}/app/login`);
      await expect(navPage.locator('#server-label')).toHaveText('SOURCE_SERVER');

      // Restore chrome.permissions.request and grant real Chrome host access via chrome://extensions
      await optionsPage.evaluate(() => {
        const orig = (window as unknown as Record<string, typeof chrome.permissions.request>).__origPermReq;
        if (orig) chrome.permissions.request = orig;
      });
      await grantHostPermissionsViaChromeExtensions(context, extensionId, [
        'http://localhost/*',
        'http://127.0.0.1/*',
      ]);

      // Enable the site now that permission is granted
      const siteToggle = optionsPage.locator('[data-testid^="toggle-site-"]').first();
      await siteToggle.click();
      await expect(optionsPage.getByTestId('options-active-rule-count')).toContainText(
        '1 active rule',
      );

      if (UPDATE_SCREENSHOTS) {
        // Capture real Options Page screenshot with active hierarchy & configured site
        await optionsPage.screenshot({
          path: path.join(SCREENSHOTS_DIR, 'options-page.png'),
          fullPage: true,
        });
      }

      // 3. Test real automatic navigation redirection + path, query, auth ticket, removal, hash preservation
      const testUrl =
        `${sourceOrigin}/app/pages/LoginAction.jsp?action=login&ticketId=ST-ABC123&environment=dev&tag=a&tag=b&utm_source=mail#section-2`;
      await navPage.goto(testUrl);

      await expect(navPage.locator('#server-label')).toHaveText('TARGET_SERVER');
      const finalUrl = new URL(navPage.url());
      expect(finalUrl.origin).toBe(targetOrigin);
      expect(finalUrl.pathname).toBe('/app/pages/LoginAction.jsp');
      expect(finalUrl.searchParams.get('action')).toBe('login');
      expect(finalUrl.searchParams.get('ticketId')).toBe('ST-ABC123');
      expect(finalUrl.searchParams.get('environment')).toBe('local');
      expect(finalUrl.searchParams.has('missingKey')).toBe(false);
      expect(finalUrl.searchParams.has('utm_source')).toBe(false);
      expect(finalUrl.searchParams.getAll('tag')).toEqual(['a', 'b']);
      expect(finalUrl.hash).toBe('#section-2');

      // Segment boundary check: /application/login must NOT redirect!
      await navPage.goto(`${sourceOrigin}/application/login`);
      await expect(navPage.locator('#server-label')).toHaveText('SOURCE_SERVER');

      // 4. Test duplicate mapped query parameter behavior directly in real Chromium
      await navPage.goto(`${sourceOrigin}/app/dup?environment=dev&environment=prod&ticket=T9`);
      await expect(navPage.locator('#server-label')).toHaveText('TARGET_SERVER');
      const dupFinalUrl = new URL(navPage.url());
      expect(dupFinalUrl.searchParams.get('ticket')).toBe('T9');
      expect(dupFinalUrl.searchParams.getAll('environment')).toEqual(['local', 'prod']);

      // 5. Test hierarchical disable/re-enable (Category toggle, Group toggle, Popup global toggle)
      const catToggle = optionsPage.locator('[data-testid^="toggle-category-"]').first();
      await catToggle.click();
      await expect(optionsPage.getByTestId('options-active-rule-count')).toContainText('0 active rule');
      await navPage.goto(`${sourceOrigin}/app/login`);
      await expect(navPage.locator('#server-label')).toHaveText('SOURCE_SERVER');

      await catToggle.click();
      await expect(optionsPage.getByTestId('options-active-rule-count')).toContainText('1 active rule');
      await expect(optionsPage.getByRole('alert')).toHaveCount(0);

      const groupToggle = optionsPage.locator('[data-testid^="toggle-group-"]').first();
      await groupToggle.click();
      await expect(optionsPage.getByTestId('options-active-rule-count')).toContainText('0 active rule');
      await navPage.goto(`${sourceOrigin}/app/login`);
      await expect(navPage.locator('#server-label')).toHaveText('SOURCE_SERVER');

      await groupToggle.click();
      await expect(optionsPage.getByTestId('options-active-rule-count')).toContainText('1 active rule');
      await expect(optionsPage.getByRole('alert')).toHaveCount(0);
      await navPage.goto(`${sourceOrigin}/app/login`);
      await expect(navPage.locator('#server-label')).toHaveText('TARGET_SERVER');

      // Popup global toggle + screenshot
      const popup2 = await context.newPage();
      await popup2.setViewportSize({ width: 380, height: 420 });
      await popup2.goto(`chrome-extension://${extensionId}/popup.html`);
      await expect(popup2.getByTestId('popup-active-rule-count')).toHaveText('1');
      if (UPDATE_SCREENSHOTS) {
        await popup2.locator('main').screenshot({
          path: path.join(SCREENSHOTS_DIR, 'popup.png'),
        });
      }
      await popup2.getByTestId('popup-global-toggle').click();
      await expect(popup2.getByTestId('popup-status-badge')).toHaveText('Paused');
      await expect(popup2.getByTestId('popup-active-rule-count')).toHaveText('0');

      await navPage.goto(`${sourceOrigin}/app/login`);
      await expect(navPage.locator('#server-label')).toHaveText('SOURCE_SERVER');

      await popup2.getByTestId('popup-global-toggle').click();
      await expect(popup2.getByTestId('popup-status-badge')).toHaveText('Active');
      await expect(popup2.getByTestId('popup-active-rule-count')).toHaveText('1');
      await popup2.close();

      // 6. Test Redirect Loop Prevention: add reverse rule targetOrigin -> sourceOrigin
      await addSiteBtn.click();
      await optionsPage.getByTestId('site-name-input').fill('Reverse Loop Site');
      await optionsPage.getByTestId('source-url-input').fill(targetOrigin);
      await optionsPage.getByTestId('target-url-input').fill(sourceOrigin);
      await optionsPage.getByTestId('path-prefix-input').fill('/app');
      await optionsPage.getByTestId('save-site-btn').click();

      await expect(optionsPage.getByTestId('options-active-rule-count')).toContainText('0 active rule');
      await navPage.goto(`${sourceOrigin}/app/login`);
      await expect(navPage.locator('#server-label')).toHaveText('SOURCE_SERVER');

      // Delete the reverse loop rule -> original rule resumes
      await optionsPage.getByTestId('delete-site-btn').click();
      await optionsPage.getByRole('dialog').getByRole('button', { name: 'Delete Site' }).click();
      await expect(optionsPage.getByTestId('options-active-rule-count')).toContainText('1 active rule');

      // 7. Verify Test URL simulator in Options UI
      await optionsPage
        .getByTestId('test-url-input')
        .fill(`${sourceOrigin}/app/sim?ticket=XYZ&environment=staging&utm_source=ads#frag`);
      await optionsPage.getByTestId('run-test-url-btn').click();
      await expect(optionsPage.getByTestId('test-url-output')).toHaveText(
        `${targetOrigin}/app/sim?ticket=XYZ&environment=local#frag`,
      );

      // 8. Verify Permissions Modal Escape handling & granted origins listing
      await optionsPage.getByTestId('open-permissions-btn').click();
      await expect(optionsPage.getByTestId('granted-origins-list')).toContainText(
        'http://localhost/*',
      );
      await optionsPage.keyboard.press('Escape');
      await expect(optionsPage.getByRole('dialog')).toHaveCount(0);
      await optionsPage.getByTestId('open-permissions-btn').click();
      await expect(optionsPage.getByTestId('granted-origins-list')).toContainText(
        'http://localhost/*',
      );
      await optionsPage.getByRole('dialog').getByRole('button', { name: 'Close' }).click();

      // 9. Verify full Export & Import round-trip in Options UI
      const exportedJson = await optionsPage.evaluate(async () => {
        const res = await chrome.storage.local.get('urm_config');
        return JSON.stringify(res.urm_config, null, 2);
      });
      await optionsPage.getByTestId('open-import-export-btn').click();
      await optionsPage.getByTestId('import-json-textarea').fill('{invalid');
      await expect(optionsPage.getByRole('dialog')).toContainText('Import validation failed');

      await optionsPage.getByTestId('import-json-textarea').fill(exportedJson);
      await expect(optionsPage.getByRole('dialog')).toContainText('Valid configuration (schema v1)');
      await optionsPage.getByTestId('confirm-import-overwrite').check();
      await optionsPage.getByTestId('apply-import-btn').click();
      await expect(optionsPage.getByTestId('options-active-rule-count')).toContainText('1 active rule');

      // 9b. Switch to Light Mode, verify Light theme primary brand color & Popup sync
      await themeToggleBtn.click();
      await expect(optionsPage.locator('html')).toHaveAttribute('data-theme', 'light');
      await expect(themeToggleBtn).toHaveAttribute('aria-label', 'Switch to Dark Mode');
      await expect(optionsPage.getByTestId('new-group-btn')).toHaveCSS(
        'background-color',
        'rgb(0, 103, 192)',
      );

      const syncedPopup = await context.newPage();
      await syncedPopup.goto(`chrome-extension://${extensionId}/popup.html`);
      await expect(syncedPopup.locator('html')).toHaveAttribute('data-theme', 'light');
      await syncedPopup.close();

      // 10. Test persistence across browser restart (including Light theme persistence)
      await context.close();
      activeContext = null;
      ({ context, extensionId } = await launchExtensionContext(userDataDir));
      activeContext = context;

      const restartedOptions = await context.newPage();
      await restartedOptions.goto(`chrome-extension://${extensionId}/options.html`);
      await expect(restartedOptions.locator('html')).toHaveAttribute('data-theme', 'light');
      await expect(restartedOptions.getByTestId('theme-toggle-btn')).toHaveAttribute(
        'aria-label',
        'Switch to Dark Mode',
      );
      await expect(restartedOptions.getByTestId('options-active-rule-count')).toContainText(
        '1 active rule',
      );

      const restartedNav = await context.newPage();
      await restartedNav.goto(`${sourceOrigin}/app/restart?ticketId=KEEP1&environment=prod#done`);
      await expect(restartedNav.locator('#server-label')).toHaveText('TARGET_SERVER');
      const restartedUrl = new URL(restartedNav.url());
      expect(restartedUrl.searchParams.get('ticketId')).toBe('KEEP1');
      expect(restartedUrl.searchParams.get('environment')).toBe('local');
      expect(restartedUrl.hash).toBe('#done');

      // 11. Verify revoking permission in Permissions Modal deactivates the active DNR rule
      await restartedOptions.getByTestId('open-permissions-btn').click();
      const revokeBtn = restartedOptions.getByRole('button', {
        name: 'Revoke permission for http://localhost/*',
      });
      await expect(revokeBtn).toBeVisible();
      await revokeBtn.click();
      await restartedOptions.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
      await expect(restartedOptions.getByTestId('options-active-rule-count')).toContainText(
        '0 active rule',
      );

      await context.close();
      activeContext = null;
    } finally {
      if (activeContext) {
        await activeContext.close().catch(() => undefined);
      }
      await stopTestServer(sourceServer);
      await stopTestServer(targetServer);
      try {
        fs.rmSync(userDataDir, {
          recursive: true,
          force: true,
          maxRetries: 5,
          retryDelay: 250,
        });
      } catch {
        // Ignore transient Windows file lock on temp profile dir
      }
    }
  });
});
