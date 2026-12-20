import { describe, expect, it } from 'vitest';
import { matchesPathPrefix, matchesSiteUrl } from '@/src/domain/UrlMatcher';
import { createEmptySite } from '@/src/domain/models/defaults';

describe('UrlMatcher', () => {
  it('matches exact origin (scheme, host, port) and rejects subdomains or different schemes/ports', () => {
    const site = createEmptySite({
      name: 'Example',
      sourceBaseUrl: 'https://app.example.com',
      targetBaseUrl: 'http://localhost:8081',
    });

    expect(matchesSiteUrl(site, 'https://app.example.com/login')).toBe(true);
    expect(matchesSiteUrl(site, 'https://app.example.com:443/login')).toBe(true);

    // Reject different scheme
    expect(matchesSiteUrl(site, 'http://app.example.com/login')).toBe(false);
    // Reject subdomain
    expect(matchesSiteUrl(site, 'https://sub.app.example.com/login')).toBe(false);
    // Reject parent domain
    expect(matchesSiteUrl(site, 'https://example.com/login')).toBe(false);
    // Reject different port
    expect(matchesSiteUrl(site, 'https://app.example.com:8443/login')).toBe(false);
    // Reject unrelated domain containing substring
    expect(matchesSiteUrl(site, 'https://app.example.com.evil.org/login')).toBe(false);
  });

  it('matches explicit non-default port exactly', () => {
    const site = createEmptySite({
      name: 'Ported',
      sourceBaseUrl: 'https://dev.example.com:8443',
      targetBaseUrl: 'http://localhost:8080',
    });

    expect(matchesSiteUrl(site, 'https://dev.example.com:8443/test')).toBe(true);
    expect(matchesSiteUrl(site, 'https://dev.example.com/test')).toBe(false);
  });

  it('enforces segment-boundary path prefix matching', () => {
    expect(matchesPathPrefix('/app', '/app')).toBe(true);
    expect(matchesPathPrefix('/app/', '/app')).toBe(true);
    expect(matchesPathPrefix('/app/login', '/app')).toBe(true);
    expect(matchesPathPrefix('/application/login', '/app')).toBe(false);
    expect(matchesPathPrefix('/my/app', '/app')).toBe(false);
  });
});
