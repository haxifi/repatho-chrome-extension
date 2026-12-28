import { describe, expect, it } from 'vitest';
import {
  normalizeBaseUrl,
  parseBaseUrl,
  validateAndNormalizePathPrefix,
  validateConfiguration,
  validateSite,
} from '@/src/domain/UrlValidator';
import {
  createDefaultConfiguration,
  createEmptyCategory,
  createEmptyGroup,
  createEmptySite,
  createQueryMapping,
} from '@/src/domain/models/defaults';

describe('UrlValidator', () => {
  describe('parseBaseUrl', () => {
    it('accepts valid http and https origins including localhost and private hosts', () => {
      expect(parseBaseUrl('https://example.com')).toEqual({
        ok: true,
        value: {
          scheme: 'https',
          hostname: 'example.com',
          port: '',
          origin: 'https://example.com',
        },
      });

      expect(parseBaseUrl('http://localhost:8081')).toEqual({
        ok: true,
        value: {
          scheme: 'http',
          hostname: 'localhost',
          port: '8081',
          origin: 'http://localhost:8081',
        },
      });

      expect(parseBaseUrl('http://127.0.0.1:3000/')).toEqual({
        ok: true,
        value: {
          scheme: 'http',
          hostname: '127.0.0.1',
          port: '3000',
          origin: 'http://127.0.0.1:3000',
        },
      });

      expect(parseBaseUrl('http://192.168.10.25:9000')).toEqual({
        ok: true,
        value: {
          scheme: 'http',
          hostname: '192.168.10.25',
          port: '9000',
          origin: 'http://192.168.10.25:9000',
        },
      });
    });

    it('normalizes default ports 80 and 443', () => {
      expect(normalizeBaseUrl('https://example.com:443')).toBe('https://example.com');
      expect(normalizeBaseUrl('http://example.com:80')).toBe('http://example.com');
    });

    it('rejects unsupported schemes, paths, queries, fragments, credentials, and whitespace', () => {
      expect(parseBaseUrl('')).toMatchObject({ ok: false, code: 'EMPTY_BASE_URL' });
      expect(parseBaseUrl('ftp://example.com')).toMatchObject({
        ok: false,
        code: 'UNSUPPORTED_SCHEME',
      });
      expect(parseBaseUrl('javascript:alert(1)')).toMatchObject({
        ok: false,
        code: 'UNSUPPORTED_SCHEME',
      });
      expect(parseBaseUrl('chrome://extensions')).toMatchObject({
        ok: false,
        code: 'UNSUPPORTED_SCHEME',
      });
      expect(parseBaseUrl('chrome-extension://abcdef')).toMatchObject({
        ok: false,
        code: 'UNSUPPORTED_SCHEME',
      });
      expect(parseBaseUrl('file:///C:/test.html')).toMatchObject({
        ok: false,
        code: 'UNSUPPORTED_SCHEME',
      });
      expect(parseBaseUrl('data:text/html,hi')).toMatchObject({
        ok: false,
        code: 'UNSUPPORTED_SCHEME',
      });
      expect(parseBaseUrl('http://localhost:0')).toMatchObject({
        ok: false,
        code: 'INVALID_PORT',
      });
      expect(parseBaseUrl('https://example.com/app')).toMatchObject({
        ok: false,
        code: 'BASE_URL_HAS_PATH',
      });
      expect(parseBaseUrl('https://example.com?foo=bar')).toMatchObject({
        ok: false,
        code: 'BASE_URL_HAS_QUERY_OR_HASH',
      });
      expect(parseBaseUrl('https://example.com#section')).toMatchObject({
        ok: false,
        code: 'BASE_URL_HAS_QUERY_OR_HASH',
      });
      expect(parseBaseUrl('https://user:pass@example.com')).toMatchObject({
        ok: false,
        code: 'CREDENTIALS_IN_URL',
      });
      expect(parseBaseUrl(' https://example.com')).toMatchObject({
        ok: false,
        code: 'WHITESPACE_IN_URL',
      });
      expect(parseBaseUrl('not-a-url')).toMatchObject({
        ok: false,
        code: 'INVALID_BASE_URL',
      });
    });
  });

  describe('validateAndNormalizePathPrefix', () => {
    it('accepts empty or valid prefixes and normalizes trailing slashes', () => {
      expect(validateAndNormalizePathPrefix(undefined)).toEqual({ ok: true, value: undefined });
      expect(validateAndNormalizePathPrefix('')).toEqual({ ok: true, value: undefined });
      expect(validateAndNormalizePathPrefix('/app')).toEqual({ ok: true, value: '/app' });
      expect(validateAndNormalizePathPrefix('/app/v1/')).toEqual({
        ok: true,
        value: '/app/v1',
      });
    });

    it('rejects invalid path prefixes', () => {
      expect(validateAndNormalizePathPrefix('app')).toMatchObject({
        ok: false,
        code: 'PATH_PREFIX_MISSING_LEADING_SLASH',
      });
      expect(validateAndNormalizePathPrefix('/app?a=1')).toMatchObject({
        ok: false,
        code: 'PATH_PREFIX_HAS_QUERY_OR_HASH',
      });
      expect(validateAndNormalizePathPrefix('/app#hash')).toMatchObject({
        ok: false,
        code: 'PATH_PREFIX_HAS_QUERY_OR_HASH',
      });
      expect(validateAndNormalizePathPrefix('/app//sub')).toMatchObject({
        ok: false,
        code: 'PATH_PREFIX_EMPTY_SEGMENT',
      });
      expect(validateAndNormalizePathPrefix('/app/../admin')).toMatchObject({
        ok: false,
        code: 'PATH_PREFIX_DOT_SEGMENT',
      });
      expect(validateAndNormalizePathPrefix('/app\\admin')).toMatchObject({
        ok: false,
        code: 'PATH_PREFIX_BACKSLASH',
      });
    });

    it('rejects non-finite sortOrder and forbidden query key characters', () => {
      const site = createEmptySite({
        name: 'Bad Key Chars',
        sourceBaseUrl: 'https://remote.example.com',
        targetBaseUrl: 'http://localhost:8080',
        queryMappings: [
          createQueryMapping('a=b', '1'),
          createQueryMapping('a&b', '2'),
          createQueryMapping('a#b', '3'),
          createQueryMapping('a?b', '4'),
          createQueryMapping('a b', '5'),
          createQueryMapping('a\u0000b', '6'),
        ],
      });
      const siteRes = validateSite(site);
      expect(siteRes.valid).toBe(false);
      expect(siteRes.issues.filter((i) => i.code === 'INVALID_QUERY_KEY')).toHaveLength(6);

      const cfg = createDefaultConfiguration();
      cfg.groups.push(createEmptyGroup({ name: 'G', sortOrder: Number.NaN }));
      expect(validateConfiguration(cfg).issues.some((i) => i.code === 'INVALID_SORT_ORDER')).toBe(
        true,
      );
    });
  });

  describe('validateSite', () => {
    it('rejects self-referencing redirects', () => {
      const site = createEmptySite({
        name: 'Self',
        sourceBaseUrl: 'https://example.com:443',
        targetBaseUrl: 'https://example.com',
      });
      const result = validateSite(site);
      expect(result.valid).toBe(false);
      expect(result.issues.some((i) => i.code === 'SELF_REDIRECT')).toBe(true);
    });

    it('rejects empty query keys, duplicate mappings, and mapping+removal conflicts', () => {
      const site = createEmptySite({
        name: 'Invalid Query Config',
        sourceBaseUrl: 'https://remote.example.com',
        targetBaseUrl: 'http://localhost:8080',
        queryMappings: [
          createQueryMapping('', 'local'),
          createQueryMapping('env', 'local'),
          createQueryMapping('env', 'dev'),
          createQueryMapping('server', 'localhost'),
        ],
        queryRemovals: ['server', 'debug', 'debug'],
      });

      const result = validateSite(site);
      expect(result.valid).toBe(false);
      const codes = result.issues.map((i) => i.code);
      expect(codes).toContain('INVALID_QUERY_KEY');
      expect(codes).toContain('DUPLICATE_QUERY_MAPPING');
      expect(codes).toContain('DUPLICATE_QUERY_REMOVAL');
      expect(codes).toContain('CONFLICTING_QUERY_PARAM');
    });
  });

  describe('validateConfiguration', () => {
    it('rejects duplicate entity IDs across groups, categories, and sites', () => {
      const sharedId = 'dup-id-1';
      const config = createDefaultConfiguration();
      config.groups.push(
        createEmptyGroup({
          id: sharedId,
          name: 'G1',
          categories: [
            createEmptyCategory({
              id: 'cat-1',
              name: 'C1',
              sites: [
                createEmptySite({
                  id: sharedId,
                  name: 'S1',
                  sourceBaseUrl: 'https://a.example.com',
                  targetBaseUrl: 'http://localhost:8080',
                }),
              ],
            }),
          ],
        }),
      );

      const result = validateConfiguration(config);
      expect(result.valid).toBe(false);
      expect(result.issues.some((i) => i.code === 'DUPLICATE_ID')).toBe(true);
    });

    it('rejects malformed queryMappings entries and non-string group descriptions without throwing', () => {
      const malformedConfig = {
        schemaVersion: 1,
        settings: { enabled: true, showNotifications: true },
        groups: [
          {
            id: 'g-1',
            name: 'G1',
            description: 123,
            enabled: true,
            sortOrder: 0,
            categories: [
              {
                id: 'c-1',
                name: 'C1',
                enabled: true,
                sortOrder: 0,
                sites: [
                  {
                    id: 's-1',
                    name: 'Site',
                    enabled: true,
                    sortOrder: 0,
                    sourceBaseUrl: 'https://a.example.com',
                    targetBaseUrl: 'http://localhost:8080',
                    queryMappings: [null, 'bad-entry'],
                    queryRemovals: [42],
                  },
                ],
              },
            ],
          },
        ],
      };

      const result = validateConfiguration(malformedConfig);
      expect(result.valid).toBe(false);
      const codes = result.issues.map((i) => i.code);
      expect(codes).toContain('INVALID_GROUP_DESCRIPTION');
      expect(codes).toContain('INVALID_QUERY_MAPPING');
      expect(codes).toContain('INVALID_QUERY_REMOVAL_KEY');
    });
  });
});
