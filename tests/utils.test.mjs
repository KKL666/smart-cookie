/**
 * utils.js 单元测试
 */
import { describe, it } from 'node:test';
import assert from 'node:assert';

// 动态导入源模块
const mod = await import('../src/lib/utils.js');

describe('utils.js', () => {
  describe('generateId()', () => {
    it('应该返回 "col-" 开头的字符串', () => {
      const id = mod.generateId();
      assert.ok(id.startsWith('col-'));
    });
    it('每次调用返回不同的 ID', () => {
      const ids = new Set();
      for (let i = 0; i < 100; i++) ids.add(mod.generateId());
      assert.strictEqual(ids.size, 100);
    });
  });

  describe('isExpired()', () => {
    it('session Cookie（无 expirationDate）不算过期', () => {
      assert.strictEqual(mod.isExpired({ name: 's', value: '1' }), false);
    });
    it('未来的时间不算过期', () => {
      const future = Math.floor(Date.now() / 1000) + 86400;
      assert.strictEqual(mod.isExpired({ expirationDate: future }), false);
    });
    it('过去的时间算过期', () => {
      const past = Math.floor(Date.now() / 1000) - 86400;
      assert.strictEqual(mod.isExpired({ expirationDate: past }), true);
    });
  });

  describe('sanitizeName()', () => {
    it('保留正常字符', () => {
      assert.strictEqual(mod.sanitizeName('知乎-主账号'), '知乎-主账号');
    });
    it('去除不安全字符', () => {
      assert.strictEqual(mod.sanitizeName('test<>.txt'), 'test__.txt');
    });
    it('空字符串返回空', () => {
      assert.strictEqual(mod.sanitizeName(''), '');
    });
  });

  describe('formatDate()', () => {
    it('格式化 ISO 日期', () => {
      const result = mod.formatDate('2024-01-20T14:22:00.000Z');
      assert.ok(result.includes('2024'));
      assert.ok(result.includes('01'));
    });
    it('空输入返回 "-"', () => {
      assert.strictEqual(mod.formatDate(''), '-');
      assert.strictEqual(mod.formatDate(null), '-');
    });
  });
});
