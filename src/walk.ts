/*
 * @author acrazing joking.young@gmail.com
 * @since 2017-08-19 00:54:46
 */

import { SyntaxKind } from './types';
import type { INode, ITag } from './types';

/**
 * Visitor callbacks used while walking an AST.
 */
export interface WalkOptions {
  /**
   * Called before visiting a node's children.
   */
  enter?(node: INode, parent: INode | undefined, index: number): void;
  /**
   * Called after visiting a node's children.
   */
  leave?(node: INode, parent: INode | undefined, index: number): void;
}

/**
 * Traverse an AST depth-first.
 */
export function walk(ast: INode[], options: WalkOptions) {
  const parents: (ITag | undefined)[] = [];
  const indices: number[] = [];
  let parent: ITag | undefined;
  let index = 0;
  while (true) {
    // Callbacks can replace the remaining children during traversal.
    const siblings = parent ? parent.body : ast;
    let node: INode;
    if (siblings && index < siblings.length) {
      node = siblings[index];
      options.enter?.(node, parent, index);
      if (node.type === SyntaxKind.Tag && Array.isArray(node.body) && node.body.length) {
        parents.push(parent);
        indices.push(index);
        parent = node;
        index = 0;
        continue;
      }
    } else {
      if (!parent) {
        return;
      }
      node = parent;
      parent = parents.pop();
      index = indices.pop()!;
    }
    options.leave?.(node, parent, index);
    index++;
  }
}
