import { describe, expect, it } from 'vitest';
import { transformUrl } from '@/src/domain/UrlTransformer';
import { createEmptySite, createQueryMapping } from '@/src/domain/models/defaults';

describe('UrlTransformer', () => {
  it('replaces origin while preserving path, query parameters, auth tickets, and hash', () => {
    const site = createEmptySite({
      name: 'Dev Portal',
      sourceBaseUrl: 'https://portal-dev.example.com',
      targetBaseUrl: 'http://localhost:8081',
    });

    const input =
      'https://portal-dev.example.com/app/pages/LoginAction.jsp?action=login&ticketId=ST-998877-xyz&desktopAlias=Default#section-2';
    const result = transformUrl(site, input);

    expect(result).toEqual({
      matched: true,
      redirected: true,
      originalUrl: input,
      transformedUrl:
        'http://localhost:8081/app/pages/LoginAction.jsp?action=login&ticketId=ST-998877-xyz&desktopAlias=Default#section-2',
    });
  });

  it('replaces only existing mapped parameters without adding missing ones', () => {
    const site = createEmptySite({
      name: 'Selective Query',
      sourceBaseUrl: 'https://remote.example.com',
      targetBaseUrl: 'http://localhost:3000',
      queryMappings: [
        createQueryMapping('environment', 'local'),
        createQueryMapping('missingKey', 'should-not-appear'),
      ],
    });

    const input =
      'https://remote.example.com/callback?ticket=ABC123&environment=staging&other=1';
    const result = transformUrl(site, input);

    expect(result.redirected).toBe(true);
    expect(result.transformedUrl).toBe(
      'http://localhost:3000/callback?ticket=ABC123&environment=local&other=1',
    );
  });

  it('preserves unrelated duplicate query parameters and replaces first mapped occurrence deterministically', () => {
    const site = createEmptySite({
      name: 'Duplicate Query Test',
      sourceBaseUrl: 'https://remote.example.com',
      targetBaseUrl: 'http://localhost:8080',
      queryMappings: [createQueryMapping('env', 'local')],
    });

    const input =
      'https://remote.example.com/items?tag=a&env=dev&tag=b&env=test&ticket=T1';
    const result = transformUrl(site, input);

    expect(result.redirected).toBe(true);
    expect(result.transformedUrl).toBe(
      'http://localhost:8080/items?tag=a&env=local&tag=b&env=test&ticket=T1',
    );
  });

  it('removes only explicitly configured queryRemovals while preserving all others', () => {
    const site = createEmptySite({
      name: 'Query Removal',
      sourceBaseUrl: 'https://remote.example.com',
      targetBaseUrl: 'http://localhost:8080',
      queryMappings: [createQueryMapping('mode', 'debug')],
      queryRemovals: ['utm_source', 'cacheBust'],
    });

    const input =
      'https://remote.example.com/view?utm_source=email&mode=prod&ticket=XYZ&cacheBust=123&utm_source=dup#top';
    const result = transformUrl(site, input);

    expect(result.redirected).toBe(true);
    expect(result.transformedUrl).toBe(
      'http://localhost:8080/view?mode=debug&ticket=XYZ#top',
    );
  });

  it('preserves URL encoding safely when transforming query parameters', () => {
    const site = createEmptySite({
      name: 'Encoded Params',
      sourceBaseUrl: 'https://remote.example.com',
      targetBaseUrl: 'http://localhost:8080',
      queryMappings: [createQueryMapping('redirectUri', 'http://localhost:8080/cb?x=1&y=2')],
    });

    const input =
      'https://remote.example.com/auth?redirectUri=https%3A%2F%2Fremote.example.com%2Fcb&state=a%2Bb%3Dc';
    const result = transformUrl(site, input);

    expect(result.redirected).toBe(true);
    const parsed = new URL(result.transformedUrl!);
    expect(parsed.searchParams.get('redirectUri')).toBe('http://localhost:8080/cb?x=1&y=2');
    expect(parsed.searchParams.get('state')).toBe('a+b=c');
  });

  it('returns matched=false for non-matching origins or path prefixes', () => {
    const site = createEmptySite({
      name: 'Scoped',
      sourceBaseUrl: 'https://remote.example.com',
      targetBaseUrl: 'http://localhost:8080',
      matchPathPrefix: '/portal',
    });

    expect(transformUrl(site, 'https://remote.example.com/portal-v2/home')).toEqual({
      matched: false,
      redirected: false,
      originalUrl: 'https://remote.example.com/portal-v2/home',
    });

    expect(transformUrl(site, 'not-a-valid-url').matched).toBe(false);
  });

  it('preserves raw %20 percent-encoding and valueless flag params on untouched parameters', () => {
    const site = createEmptySite({
      name: 'Raw Query Parity',
      sourceBaseUrl: 'https://remote.example.com',
      targetBaseUrl: 'http://localhost:8080',
      queryMappings: [createQueryMapping('env', 'local')],
      queryRemovals: ['utm_source'],
    });

    const input =
      'https://remote.example.com/view?flag&empty=&spaced=hello%20world&plus=a+b&env=dev&utm_source=email#sec';
    const result = transformUrl(site, input);

    expect(result.redirected).toBe(true);
    expect(result.transformedUrl).toBe(
      'http://localhost:8080/view?flag&empty=&spaced=hello%20world&plus=a+b&env=local#sec',
    );
  });

  it('handles malformed percent-encoding, valueless mapped flags, and empty replacement values safely', () => {
    const site = createEmptySite({
      name: 'Edge Query Cases',
      sourceBaseUrl: 'https://remote.example.com',
      targetBaseUrl: 'http://localhost:8080',
      queryMappings: [
        createQueryMapping('flag', 'enabled'),
        createQueryMapping('env', ''),
      ],
      queryRemovals: ['drop'],
    });

    const input =
      'https://remote.example.com/path?bad=%E0%A4%A&flag&env=dev&drop=1&utf8=caf%C3%A9#frag-1';
    const result = transformUrl(site, input);

    expect(result.redirected).toBe(true);
    expect(result.transformedUrl).toBe(
      'http://localhost:8080/path?bad=%E0%A4%A&flag=enabled&env=&utf8=caf%C3%A9#frag-1',
    );
  });
});
