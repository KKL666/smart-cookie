/**
 * domain-matcher.js 单元测试
 */
import { describe, it } from 'node:test';
import assert from 'node:assert';

const mod = await import('../src/lib/domain-matcher.js');

describe('domain-matcher.js', () => {
  describe('cookieDomainMatchesUrl()', () => {
    it('精确域名匹配', () => {
      assert.ok(mod.cookieDomainMatchesUrl('.zhihu.com', 'https://www.zhihu.com/question'));
      assert.ok(mod.cookieDomainMatchesUrl('zhihu.com', 'https://zhihu.com/'));
    });
    it('不匹配不同域名', () => {
      assert.strictEqual(mod.cookieDomainMatchesUrl('.zhihu.com', 'https://www.baidu.com'), false);
    });
    it('空输入返回 false', () => {
      assert.strictEqual(mod.cookieDomainMatchesUrl('', 'https://example.com'), false);
      assert.strictEqual(mod.cookieDomainMatchesUrl('.example.com', ''), false);
    });
  });

  describe('buildCookieUrl()', () => {
    it('Secure Cookie 使用 https', () => {
      const url = mod.buildCookieUrl({ domain: '.zhihu.com', path: '/', secure: true });
      assert.ok(url.startsWith('https://'));
    });
    it('非 Secure Cookie 使用 http', () => {
      const url = mod.buildCookieUrl({ domain: 'example.com', path: '/', secure: false });
      assert.ok(url.startsWith('http://'));
    });
    it('去掉 domain 前导点', () => {
      const url = mod.buildCookieUrl({ domain: '.zhihu.com', path: '/', secure: true });
      assert.ok(url.includes('zhihu.com'));
      assert.ok(!url.includes('.zhihu.com'));
    });
    it('path 为空时默认为 /', () => {
      const url = mod.buildCookieUrl({ domain: 'example.com', secure: false });
      assert.ok(url.endsWith('/'));
    });
  });

  describe('extractDomain()', () => {
    it('从完整 URL 中提取域名', () => {
      assert.strictEqual(mod.extractDomain('https://www.zhihu.com/question/123'), 'www.zhihu.com');
    });
  });

  describe('getRegistrableDomain()', () => {
    it('获取 TLD+1', () => {
      assert.strictEqual(mod.getRegistrableDomain('www.zhihu.com'), 'zhihu.com');
    });
    it('单标签域名原样返回', () => {
      assert.strictEqual(mod.getRegistrableDomain('localhost'), 'localhost');
    });
  });

  describe('isPublicSuffix()', () => {
    it('TLD 是公共后缀', () => {
      assert.ok(mod.isPublicSuffix('com'));
      assert.ok(mod.isPublicSuffix('.cn'));
    });
    it('普通域名不是公共后缀', () => {
      assert.strictEqual(mod.isPublicSuffix('zhihu.com'), false);
    });
  });
});
