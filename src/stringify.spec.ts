/*
 * @author acrazing joking.young@gmail.com
 * @since 2026-05-15 15:16:00
 */

import * as assert from 'node:assert';
import { parse } from './parse';
import { getAttribute, removeAttribute, setAttribute, stringify } from './stringify';
import { SyntaxKind } from './types';
import type { IAttribute, INode, ITag } from './types';

function assertTagNode(node: INode): asserts node is ITag {
  assert.strictEqual(node.type, SyntaxKind.Tag);
}

function attr(name: string, value?: string, quote: "'" | '"' | undefined = '"'): IAttribute {
  return {
    start: 0,
    end: 0,
    name: {
      start: 0,
      end: 0,
      type: SyntaxKind.Text,
      value: name,
    },
    value:
      value === void 0
        ? void 0
        : {
            start: 0,
            end: 0,
            value,
            quote,
          },
  };
}

describe('stringify', () => {
  it('serializes parsed HTML back to HTML', () => {
    const input =
      '<!doctype html><DIV a b=c d=\'e\' f="g"><span>Text</span><img src=x></DIV><!-- comment --><! short ><? pi ?>';
    assert.strictEqual(stringify(parse(input)), input);
  });

  it('preserves empty comments before other nodes', () => {
    const html = '<!----><p>ok</p>';
    const ast = parse(html);
    expect(ast).toMatchObject([{ name: '!--', body: [] }, { name: 'p' }]);
    assert.strictEqual(stringify(ast), html);
  });

  it('preserves trailing slashes in unquoted URLs and the end of the link', () => {
    const html = '<img src=x/><a href=/docs/>More</a> text';
    assert.strictEqual(stringify(parse(html)), html);
  });

  it('serializes a single node', () => {
    const ast = parse('<span>Text</span>');
    assert.strictEqual(stringify(ast[0]), '<span>Text</span>');
  });

  it('returns the live attribute used for serialization', () => {
    const ast = parse('<a href="before" disabled>Link</a>');
    assertTagNode(ast[0]);
    const href = getAttribute(ast[0], 'href');
    assert.strictEqual(href, ast[0].attributes[0]);
    assert.ok(href.value);
    href.value.value = 'after';
    assert.strictEqual(stringify(ast), '<a href="after" disabled>Link</a>');
  });

  it('reads and updates the first exact match in source order', () => {
    const [tag] = parse('<a HREF="upper" href="first" href="second">Link</a>');
    assertTagNode(tag);
    assert.strictEqual(getAttribute(tag, 'Href'), undefined);
    assert.strictEqual(getAttribute(tag, 'href'), tag.attributes[1]);
    setAttribute(tag, 'href', 'updated');
    assert.strictEqual(getAttribute(tag, 'href')?.value?.value, 'updated');
    assert.strictEqual(stringify(tag), '<a HREF="upper" href="updated" href="second">Link</a>');
  });

  it('finds a newly added attribute', () => {
    const ast = parse('<a>Link</a>');
    assertTagNode(ast[0]);
    setAttribute(ast[0], 'target', '_blank');
    assert.strictEqual(getAttribute(ast[0], 'target')?.value?.value, '_blank');
    assert.strictEqual(stringify(ast), '<a target="_blank">Link</a>');
  });

  it('distinguishes boolean attributes from missing ones', () => {
    const ast = parse('<input>');
    assertTagNode(ast[0]);
    assert.strictEqual(getAttribute(ast[0], 'disabled'), undefined);
    setAttribute(ast[0], 'disabled');
    const disabled = getAttribute(ast[0], 'disabled');
    assert.ok(disabled);
    assert.strictEqual(disabled.value, undefined);
    assert.strictEqual(stringify(ast), '<input disabled>');
  });

  it('removes all matching attributes', () => {
    const ast = parse('<a href="one" href="two" target="_blank">Link</a>');
    assertTagNode(ast[0]);
    removeAttribute(ast[0], 'href');
    assert.strictEqual(getAttribute(ast[0], 'href'), undefined);
    assert.strictEqual(stringify(ast), '<a target="_blank">Link</a>');
  });

  it('serializes attributes added to attributes array', () => {
    const ast = parse('<a href="link">Link</a>');
    assertTagNode(ast[0]);
    ast[0].attributes.push(attr('target', '_blank'));
    assert.strictEqual(getAttribute(ast[0], 'target'), ast[0].attributes[1]);
    assert.strictEqual(stringify(ast), '<a href="link" target="_blank">Link</a>');
  });

  it('serializes self-closed non-void tags with a trailing slash', () => {
    assert.strictEqual(
      stringify(parse('<svg><rect width="10" height="10"/><circle r="5"/></svg>')),
      '<svg><rect width="10" height="10"/><circle r="5"/></svg>',
    );
    assert.strictEqual(stringify(parse('<svg/><p>x</p>')), '<svg/><p>x</p>');
    assert.strictEqual(stringify(parse('<MyIcon/><span>a</span>')), '<MyIcon/><span>a</span>');
  });

  it('separates the closing slash from a final unquoted attribute value', () => {
    const html = '<svg><rect width=10 /><circle r=5 hidden/></svg>';
    assert.strictEqual(stringify(parse(html)), html);
  });

  it('keeps self-closed SVG images separate from their siblings', () => {
    const html = '<svg><image href="a"/><circle/></svg>';
    assert.strictEqual(stringify(parse(html)), html);
  });

  it('keeps paired SVG images separate from their siblings', () => {
    const html = '<svg><image href="x"></image><circle/></svg>';
    assert.strictEqual(stringify(parse(html)), html);
  });

  it('still normalizes HTML void elements without a slash', () => {
    assert.strictEqual(stringify(parse('<IMG src=x /><br/><image>')), '<IMG src=x><br><image>');
  });

  it('preserves missing close tags from the AST shape', () => {
    assert.strictEqual(stringify(parse('<div>Text')), '<div>Text');
  });

  it('serializes incomplete open tags without a closing angle bracket', () => {
    assert.strictEqual(stringify(parse('<div')), '<div');
  });
});
