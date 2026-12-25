import { describe, expect, it } from 'vitest';
import {
  RuleCompiler,
  buildExactOriginRegexFilter,
  computeRulePriority,
  generateDeterministicRuleId,
} from '@/src/domain/RuleCompiler';
import {
  createDefaultConfiguration,
  createEmptyCategory,
  createEmptyGroup,
  createEmptySite,
  createQueryMapping,
} from '@/src/domain/models/defaults';

describe('RuleCompiler', () => {
  it('generates deterministic positive integer rule IDs and resolves collisions', () => {
    const used1 = new Set<number>();
    const used2 = new Set<number>();
    const idA1 = generateDeterministicRuleId('site-alpha', used1);
    const idA2 = generateDeterministicRuleId('site-alpha', used2);

    expect(idA1).toBe(idA2);
    expect(Number.isInteger(idA1)).toBe(true);
    expect(idA1).toBeGreaterThanOrEqual(1);

    // Force collision
    const collisionSet = new Set<number>([idA1]);
    const nextId = generateDeterministicRuleId('site-alpha', collisionSet);
    expect(nextId).not.toBe(idA1);
    expect(nextId).toBeGreaterThanOrEqual(1);
  });

  it('builds exact-origin regexFilter respecting scheme, port, and segment-boundary prefix', () => {
    const regex = new RegExp(
      buildExactOriginRegexFilter('https://example.com', '/app'),
    );

    expect(regex.test('https://example.com/app')).toBe(true);
    expect(regex.test('https://example.com/app/login?x=1')).toBe(true);
    expect(regex.test('https://example.com:443/app')).toBe(true);
    expect(regex.test('https://example.com/application/login')).toBe(false);
    expect(regex.test('https://sub.example.com/app')).toBe(false);
    expect(regex.test('http://example.com/app')).toBe(false);
    expect(regex.test('https://example.com:8443/app')).toBe(false);
  });

  it('compiles DNR transform rules with replaceOnly: true and explicit port clearing', () => {
    const config = createDefaultConfiguration();
    config.groups.push(
      createEmptyGroup({
        id: 'g1',
        name: 'G1',
        categories: [
          createEmptyCategory({
            id: 'c1',
            name: 'C1',
            sites: [
              createEmptySite({
                id: 's1',
                name: 'Remote to Local',
                sourceBaseUrl: 'https://app.example.com:8443',
                targetBaseUrl: 'http://localhost',
                matchPathPrefix: '/portal',
                queryMappings: [createQueryMapping('env', 'local')],
                queryRemovals: ['debug'],
              }),
            ],
          }),
        ],
      }),
    );

    const compiler = new RuleCompiler();
    const result = compiler.compileConfiguration(config);

    expect(result.conflicts).toHaveLength(0);
    expect(result.rules).toHaveLength(1);
    const rule = result.rules[0]!;
    expect(rule.action.redirect.transform).toEqual({
      scheme: 'http',
      host: 'localhost',
      port: '',
      queryTransform: {
        addOrReplaceParams: [{ key: 'env', value: 'local', replaceOnly: true }],
        removeParams: ['debug'],
      },
    });
    expect(rule.condition.resourceTypes).toEqual(['main_frame']);
    expect(computeRulePriority('/portal/v2')).toBeGreaterThan(computeRulePriority('/portal'));
    expect(computeRulePriority('/portal')).toBeGreaterThan(computeRulePriority(undefined));
  });

  it('escapes IPv6 loopback host brackets properly in regexFilter', () => {
    const regex = new RegExp(
      buildExactOriginRegexFilter('http://[::1]:8080', '/api'),
    );

    expect(regex.test('http://[::1]:8080/api/v1')).toBe(true);
    expect(regex.test('http://[::1]:8080/apiv1')).toBe(false);
    expect(regex.test('http://[::1]:9090/api/v1')).toBe(false);
  });
});
