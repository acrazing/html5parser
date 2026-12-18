/*
 * @author acrazing joking.young@gmail.com
 * @since 2017-08-19 00:54:46
 */

import { noNestedTags, selfCloseTags } from './config';
import { tokenize, TokenKind } from './tokenize';
import type { IToken } from './tokenize';
import { SyntaxKind } from './types';
import type { IAttribute, IAttributeValue, INode, ITag, IText } from './types';
import { getLineRanges, getPosition } from './utils';

interface IContext {
  parent: IContext | undefined;
  tag: ITag;
  svgChildren: boolean;
}

/**
 * Options that control AST construction.
 */
export interface ParseOptions {
  /**
   * Populate each tag node with an attribute lookup map.
   */
  setAttributeMap?: boolean;
  /**
   * Treat noscript content as RAWTEXT when true, matching HTML parsers with scripting enabled.
   */
  scriptingEnabled?: boolean;
}

let index: number;
let count: number;
let tokens: IToken[];
let tagChain: IContext | undefined;
let openCounts: Map<string, number> | undefined;
let nodes: INode[];
let token: IToken;
let node: IText | undefined;
let buffer: string;
let lines: number[] | undefined;

function init(input?: string, options?: ParseOptions) {
  if (input === void 0) {
    count = 0;
    tokens.length = 0;
    buffer = '';
  } else {
    tokens = tokenize(input, {
      scriptingEnabled: options?.scriptingEnabled,
    });
    count = tokens.length;
    buffer = input;
  }
  index = 0;
  tagChain = void 0;
  openCounts = void 0;
  nodes = [];
  token = void 0 as any;
  node = void 0;
  lines = void 0;
}

function pushNode(_node: ITag | IText) {
  while (
    tagChain &&
    _node.type === SyntaxKind.Tag &&
    _node.name === tagChain.tag.name &&
    noNestedTags.has(_node.name)
  ) {
    popTagChain(tagChain);
  }
  if (!tagChain) {
    nodes.push(_node);
  } else if (tagChain.tag.body) {
    tagChain.tag.end = _node.end;
    tagChain.tag.body.push(_node);
  }
}

function countOpenTag(counts: Map<string, number>, name: string) {
  counts.set(name, (counts.get(name) ?? 0) + 1);
}

function popTagChain(context: IContext) {
  tagChain = context.parent;
  if (openCounts) {
    const name = context.tag.name;
    const count = openCounts.get(name)!;
    if (count === 1) {
      openCounts.delete(name);
    } else {
      openCounts.set(name, count - 1);
    }
  }
}

function pushTagChain(tag: ITag) {
  // Children of SVG integration points use HTML rules again.
  const svgChildren =
    tag.name === 'svg' ||
    (tagChain?.svgChildren === true &&
      tag.name !== 'foreignobject' &&
      tag.name !== 'desc' &&
      tag.name !== 'title');
  tagChain = { parent: tagChain, tag, svgChildren };
  if (openCounts) {
    countOpenTag(openCounts, tag.name);
  }
  node = void 0;
}

function createLiteral(start = token.start, end = token.end, value = token.value): IText {
  return { start, end, value, type: SyntaxKind.Text };
}

function createTag(): ITag {
  return {
    start: token.start - 1, // include <
    end: token.end,
    type: SyntaxKind.Tag,
    open: createLiteral(token.start - 1), // not finished
    name: token.value,
    rawName: buffer.substring(token.start, token.end),
    attributes: [],
    attributeMap: void 0,
    body: null,
    close: null,
  };
}

function createAttribute(): IAttribute {
  return {
    start: token.start,
    end: token.end,
    name: createLiteral(),
    value: void 0,
  };
}

function createAttributeValue(): IAttributeValue {
  return {
    start: token.start,
    end: token.end,
    value:
      token.type === TokenKind.AttrValueNq
        ? token.value
        : token.value.substr(1, token.value.length - 2),
    quote:
      token.type === TokenKind.AttrValueNq
        ? void 0
        : token.type === TokenKind.AttrValueSq
          ? "'"
          : '"',
  };
}

function appendLiteral(_node: IText | IAttributeValue = node as IText) {
  _node.value += token.value;
  _node.end = token.end;
}

function unexpected() {
  if (lines === void 0) {
    lines = getLineRanges(buffer);
  }
  const [line, column] = getPosition(lines, token.start);
  throw new Error(
    `Unexpected token "${token.value}(${token.type})" at [${line},${column}]` +
      (tagChain ? ` when parsing tag: ${JSON.stringify(tagChain.tag.name)}.` : ''),
  );
}

function buildAttributeMap(tag: ITag) {
  tag.attributeMap = {};
  for (const attr of tag.attributes) {
    tag.attributeMap[attr.name.value] = attr;
  }
}

const enum OpenTagState {
  BeforeAttr,
  InName,
  AfterName,
  AfterEqual,
  InValue,
}

function parseOpenTag(): ITag {
  let state = OpenTagState.BeforeAttr;

  let attr: IAttribute = void 0 as any;

  const tag = createTag();
  pushNode(tag);
  if (tag.name === '' || tag.name === '!' || tag.name === '!--') {
    tag.open.value = '<' + tag.open.value;
    if (index === count) {
      return tag;
    } else {
      token = tokens[++index];
      if (token.type === TokenKind.OpenTagEnd) {
        if (tag.name === '!--') {
          tag.body = [];
        }
      } else {
        node = createLiteral();
        tag.body = [node];
        while (++index < count) {
          token = tokens[index];
          if (token.type === TokenKind.OpenTagEnd) {
            node = void 0;
            break;
          }
          appendLiteral();
        }
      }
      tag.close = createLiteral(token.start, token.end + 1, `${token.value}>`);
      tag.end = tag.close.end;
    }
    return tag;
  }
  while (++index < count) {
    token = tokens[index];
    if (token.type === TokenKind.OpenTagEnd) {
      tag.end = tag.open.end = token.end + 1;
      tag.open.value = buffer.substring(tag.open.start, tag.open.end);
      const svgImage = tag.name === 'image' && tagChain?.svgChildren;
      if (token.value === '' && (svgImage || !selfCloseTags.has(tag.name))) {
        tag.body = [];
        pushTagChain(tag);
      } else {
        tag.body = void 0;
      }
      break;
    } else if (state === OpenTagState.BeforeAttr) {
      if (token.type !== TokenKind.Whitespace) {
        attr = createAttribute();
        state = OpenTagState.InName;
        tag.attributes.push(attr);
      }
    } else if (state === OpenTagState.InName) {
      if (token.type === TokenKind.Whitespace) {
        state = OpenTagState.AfterName;
      } else if (token.type === TokenKind.AttrValueEq) {
        state = OpenTagState.AfterEqual;
      } else {
        appendLiteral(attr.name);
      }
    } else if (state === OpenTagState.AfterName) {
      if (token.type !== TokenKind.Whitespace) {
        if (token.type === TokenKind.AttrValueEq) {
          state = OpenTagState.AfterEqual;
        } else {
          attr = createAttribute();
          state = OpenTagState.InName;
          tag.attributes.push(attr);
        }
      }
    } else if (state === OpenTagState.AfterEqual) {
      if (token.type !== TokenKind.Whitespace) {
        attr.value = createAttributeValue();
        if (token.type === TokenKind.AttrValueNq) {
          state = OpenTagState.InValue;
        } else {
          attr.end = attr.value.end;
          state = OpenTagState.BeforeAttr;
        }
      }
    } else {
      if (token.type === TokenKind.Whitespace) {
        attr.end = attr.value!.end;
        state = OpenTagState.BeforeAttr;
      } else {
        appendLiteral(attr.value);
      }
    }
  }
  return tag;
}

function parseCloseTag() {
  const name = token.value.trim();
  if (!tagChain || (openCounts && !openCounts.has(name))) {
    return;
  }
  let match: IContext | undefined = tagChain;
  while (match && match.tag.name !== name) {
    match = match.parent;
  }
  if (!match) {
    // Build this index only after a miss. Further stray end tags can then
    // be ignored without scanning the entire chain again.
    openCounts = new Map();
    for (let current: IContext | undefined = tagChain; current; current = current.parent) {
      countOpenTag(openCounts, current.tag.name);
    }
    return;
  }
  match.tag.close = createLiteral(
    token.start - 2,
    token.end + 1,
    buffer.substring(token.start - 2, token.end + 1),
  );
  match.tag.end = match.tag.close.end;
  if (openCounts) {
    while (tagChain !== match) {
      popTagChain(tagChain);
    }
  }
  popTagChain(match);
}

/**
 * Parse an HTML string into an AST.
 */
export function parse(input: string, options?: ParseOptions): INode[] {
  const setAttributeMap = options?.setAttributeMap;
  init(input, options);
  while (index < count) {
    token = tokens[index];
    switch (token.type) {
      case TokenKind.Literal:
        if (!node) {
          node = createLiteral();
          pushNode(node);
        } else {
          appendLiteral(node);
        }
        break;
      case TokenKind.OpenTag: {
        node = void 0;
        const tag = parseOpenTag();
        if (setAttributeMap) {
          buildAttributeMap(tag);
        }
        break;
      }
      case TokenKind.CloseTag:
        node = void 0;
        parseCloseTag();
        break;
      default:
        unexpected();
        break;
    }
    index++;
  }
  const _nodes = nodes;
  init();
  return _nodes;
}
