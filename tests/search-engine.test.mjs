/**
 * search-engine.js 单元测试
 */
import { describe, it } from 'node:test';
import assert from 'node:assert';

const mod = await import('../src/lib/search-engine.js');

describe('search-engine.js', () => {
  describe('tokenize()', () => {
    it('中文 bigram 分词', () => {
      const tokens = mod.tokenize('知乎主账号');
      assert.ok(tokens.includes('知乎'));
      assert.ok(tokens.includes('乎主'));
      assert.ok(tokens.includes('账号'));
    });

    it('英文空格分词', () => {
      const tokens = mod.tokenize('hello world');
      assert.ok(tokens.includes('hello'));
      assert.ok(tokens.includes('world'));
    });

    it('大小写统一', () => {
      const tokens = mod.tokenize('GitHub');
      assert.ok(tokens.includes('github'));
    });

    it('空字符串返回空', () => {
      assert.deepStrictEqual(mod.tokenize(''), []);
      assert.deepStrictEqual(mod.tokenize(null), []);
    });

    it('中英混合', () => {
      const tokens = mod.tokenize('GitHub主号');
      assert.ok(tokens.includes('github'));
      assert.ok(tokens.includes('主号') || tokens.includes('号'));
    });
  });

  describe('rebuildIndex()', () => {
    it('从集合数组构建索引', () => {
      const collections = [
        { id: 'col-1', name: '知乎主账号', sourceDomain: 'zhihu.com' },
        { id: 'col-2', name: 'B站大会员', sourceDomain: 'bilibili.com' }
      ];
      const index = mod.rebuildIndex(collections);
      assert.ok(index.terms);
      assert.ok(index.domains);
      assert.ok(index.domains['zhihu.com']);
      assert.deepStrictEqual(index.domains['zhihu.com'], ['col-1']);
    });
  });

  describe('addToIndex()', () => {
    it('增量添加不丢失已有数据', () => {
      const index = { terms: { 'hello': ['col-1'] }, domains: { 'example.com': ['col-1'] } };
      const col = { id: 'col-2', name: '新集合', sourceDomain: 'test.com' };
      const updated = mod.addToIndex(index, col);
      assert.ok(updated.terms['hello']);
      assert.ok(updated.domains['test.com']);
    });
  });

  describe('removeFromIndex()', () => {
    it('增量移除清理条目', () => {
      const index = { terms: { 'hello': ['col-1', 'col-2'] }, domains: { 'example.com': ['col-1'] } };
      const updated = mod.removeFromIndex(index, 'col-1');
      assert.deepStrictEqual(updated.terms['hello'], ['col-2']);
      assert.strictEqual(updated.domains['example.com'], undefined);
    });
  });

  describe('search()', () => {
    const collections = [
      { id: 'col-1', name: '知乎主账号', sourceDomain: 'zhihu.com', cookieCount: 12, updatedAt: '2024-01-20T00:00:00Z' },
      { id: 'col-2', name: 'B站大会员', sourceDomain: 'bilibili.com', cookieCount: 8, updatedAt: '2024-01-15T00:00:00Z' }
    ];
    const index = mod.rebuildIndex(collections);

    it('中文关键词搜索', () => {
      const results = mod.search('知乎', collections, index);
      assert.strictEqual(results.length, 1);
      assert.strictEqual(results[0].id, 'col-1');
    });

    it('域名搜索', () => {
      const results = mod.search('bilibili', collections, index);
      assert.strictEqual(results.length, 1);
      assert.strictEqual(results[0].id, 'col-2');
    });

    it('空查询返回所有', () => {
      const results = mod.search('', collections, index);
      assert.strictEqual(results.length, 2);
    });

    it('无匹配返回空', () => {
      const results = mod.search('不存在', collections, index);
      assert.strictEqual(results.length, 0);
    });
  });
});
