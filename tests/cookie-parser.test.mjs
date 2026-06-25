/**
 * cookie-parser.js 单元测试
 */
import { describe, it } from 'node:test';
import assert from 'node:assert';

const mod = await import('../src/lib/cookie-parser.js');

describe('cookie-parser.js', () => {
  describe('parseChromeJson()', () => {
    it('解析标准 Chrome JSON 格式', () => {
      const input = JSON.stringify([
        { domain: '.example.com', expirationDate: 1735689600, hostOnly: false,
          httpOnly: true, name: 'token', path: '/', sameSite: 'lax', secure: true,
          session: false, storeId: '0', value: 'abc123', id: 1 }
      ]);
      const { cookies, errors } = mod.parseChromeJson(input);
      assert.strictEqual(errors.length, 0);
      assert.strictEqual(cookies.length, 1);
      assert.strictEqual(cookies[0].name, 'token');
      assert.strictEqual(cookies[0].value, 'abc123');
      assert.strictEqual(cookies[0].domain, '.example.com');
      assert.ok(cookies[0].secure);
      assert.ok(cookies[0].httpOnly);
    });

    it('处理 { cookies: [...] } 包装格式', () => {
      const input = JSON.stringify({ cookies: [
        { name: 'a', value: '1', domain: 'example.com' }
      ]});
      const { cookies } = mod.parseChromeJson(input);
      assert.strictEqual(cookies.length, 1);
    });

    it('无效 JSON 返回错误', () => {
      const { cookies, errors } = mod.parseChromeJson('not json');
      assert.strictEqual(cookies.length, 0);
      assert.ok(errors.length > 0);
    });

    it('跳过缺少 name 的 Cookie', () => {
      const input = JSON.stringify([
        { value: '1', domain: 'example.com' },
        { name: 'valid', value: '2', domain: 'example.com' }
      ]);
      const { cookies, errors } = mod.parseChromeJson(input);
      assert.strictEqual(cookies.length, 1);
      assert.strictEqual(cookies[0].name, 'valid');
    });
  });

  describe('parseNetscape()', () => {
    const netscapeSample = `# Netscape HTTP Cookie File
.example.com\tTRUE\t/\tTRUE\t1735689600\ttoken\tabc123
.github.com\tFALSE\t/\tFALSE\t0\tsession_cookie\txyz
`;

    it('解析标准 Netscape 格式', () => {
      const { cookies, errors } = mod.parseNetscape(netscapeSample);
      assert.strictEqual(errors.length, 0);
      assert.strictEqual(cookies.length, 2);
    });

    it('正确解析字段', () => {
      const { cookies } = mod.parseNetscape(netscapeSample);
      assert.strictEqual(cookies[0].name, 'token');
      assert.strictEqual(cookies[0].value, 'abc123');
      assert.strictEqual(cookies[0].domain, '.example.com');
      assert.ok(cookies[0].secure);
    });

    it('expiry=0 的 Cookie 为 Session Cookie', () => {
      const { cookies } = mod.parseNetscape(netscapeSample);
      assert.strictEqual(cookies[1].expirationDate, null);
    });

    it('空输入返回空并报错', () => {
      const { cookies, errors } = mod.parseNetscape('');
      assert.strictEqual(cookies.length, 0);
    });

    it('忽略注释行', () => {
      const input = '# comment line\n.example.com\tTRUE\t/\tTRUE\t1735689600\tok\tval\n';
      const { cookies } = mod.parseNetscape(input);
      assert.strictEqual(cookies.length, 1);
    });
  });

  describe('serializeToChromeJson()', () => {
    it('序列化为可解析的 JSON', () => {
      const cookies = [{ name: 'test', value: 'val', domain: 'example.com', path: '/',
        expirationDate: 1735689600, secure: true, httpOnly: false, sameSite: 'lax' }];
      const json = mod.serializeToChromeJson(cookies);
      const { cookies: parsed } = mod.parseChromeJson(json);
      assert.strictEqual(parsed.length, 1);
      assert.strictEqual(parsed[0].name, 'test');
    });
  });

  describe('serializeToNetscape()', () => {
    it('序列化为可解析的 Netscape 格式', () => {
      const cookies = [{ name: 'test', value: 'val', domain: '.example.com', path: '/',
        expirationDate: 1735689600, secure: true, httpOnly: false, sameSite: 'lax' }];
      const txt = mod.serializeToNetscape(cookies);
      const { cookies: parsed } = mod.parseNetscape(txt);
      assert.strictEqual(parsed.length, 1);
      assert.strictEqual(parsed[0].name, 'test');
      assert.strictEqual(parsed[0].value, 'val');
    });
  });

  describe('validateCookie()', () => {
    it('合法 Cookie 通过', () => {
      const r = mod.validateCookie({ name: 'a', value: '1', domain: 'example.com' });
      assert.ok(r.valid);
    });
    it('缺少 name 不通过', () => {
      const r = mod.validateCookie({ value: '1', domain: 'example.com' });
      assert.strictEqual(r.valid, false);
    });
  });

  describe('normalizeCookie()', () => {
    it('补全缺失字段', () => {
      const c = mod.normalizeCookie({ name: 'a', value: '1', domain: 'example.com' });
      assert.strictEqual(c.path, '/');
      assert.strictEqual(c.secure, false);
      assert.strictEqual(c.httpOnly, false);
      assert.strictEqual(c.sameSite, 'lax');
    });
    it('保留已有值', () => {
      const c = mod.normalizeCookie({ name: 'a', value: '1', domain: 'example.com',
        secure: true, httpOnly: true, sameSite: 'strict' });
      assert.ok(c.secure);
      assert.ok(c.httpOnly);
      assert.strictEqual(c.sameSite, 'strict');
    });
  });
});
