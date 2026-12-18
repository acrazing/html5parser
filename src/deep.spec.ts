import * as assert from 'node:assert';
import { parse } from './parse';
import { stringify } from './stringify';
import { SyntaxKind } from './types';
import type { INode } from './types';
import { walk } from './walk';

describe('depth-first traversal', () => {
  it('handles 10,000 nested tags with attribute maps, callbacks and serialization', () => {
    const depth = 10_000;
    const html = '<div id="x">'.repeat(depth) + 'text' + '</div>'.repeat(depth);
    const ast = parse(html, { setAttributeMap: true });
    let entered = 0;
    let left = 0;
    walk(ast, {
      enter(node) {
        entered++;
        if (node.type === SyntaxKind.Tag) {
          assert.strictEqual(node.attributeMap?.id.value?.value, 'x');
        }
      },
      leave() {
        left++;
      },
    });
    assert.strictEqual(entered, depth + 1);
    assert.strictEqual(left, entered);
    assert.strictEqual(stringify(ast), html);
    assert.strictEqual(stringify(ast[0]), html);
  });

  it('visits live children in order with the original parent and sibling index', () => {
    const ast = parse('a<div><br><b>x</b><i>old</i></div>c');
    const events: string[] = [];
    function label(node: INode) {
      return node.type === SyntaxKind.Tag ? node.name : node.value;
    }
    function record(event: string, node: INode, parent: INode | undefined, index: number) {
      events.push(`${event}${label(node)}@${parent ? label(parent) : 'root'}[${index}]`);
    }
    walk(ast, {
      enter(node, parent, index) {
        record('+', node, parent, index);
      },
      leave(node, parent, index) {
        record('-', node, parent, index);
        if (node.type === SyntaxKind.Tag && node.name === 'b' && parent?.type === SyntaxKind.Tag) {
          parent.body = [...parent.body!.slice(0, index + 1), ...parse('new')];
        }
      },
    });
    assert.deepStrictEqual(events, [
      '+a@root[0]',
      '-a@root[0]',
      '+div@root[1]',
      '+br@div[0]',
      '-br@div[0]',
      '+b@div[1]',
      '+x@b[0]',
      '-x@b[0]',
      '-b@div[1]',
      '+new@div[2]',
      '-new@div[2]',
      '-div@root[1]',
      '+c@root[2]',
      '-c@root[2]',
    ]);
  });
});
