import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { RichMarkdownBody } from '../src/components/MarkdownResponse';
import { fenced } from '../src/core/extensions';

const show = (content: string) => renderToStaticMarkup(createElement(RichMarkdownBody, { content })).replace(/<[^>]+>/g, '');

it('shows a code block without its fence, however long the fence is', () => {
  expect(show('a\n```ts\nlet x\n```\nb')).not.toContain('`');
  expect(show(fenced('plain'))).not.toContain('`');
});

it('ends a block only with a fence of the same length', () => {
  const text = show(`${fenced('one\n```\ntwo\n``````\nthree')}\nafter`);
  for (const part of ['one', 'two', 'three', 'after']) expect(text).toContain(part);
  expect(text).not.toContain('`'.repeat(7));
  expect(text).toContain('`'.repeat(6));
});
