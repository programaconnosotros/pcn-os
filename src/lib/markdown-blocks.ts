import { Children, isValidElement, type ReactNode } from 'react';
import { Markdown } from './markdown';

// How the forum's own Markdown reads a text, for the rule that checks the extracted forum threads
// (src/data/temas-foro-extraidos/text-rules.ts). Read with the renderer of the page itself, so the
// two never disagree about what is a mark or a link.

type ElementNode = { href?: string; children?: ReactNode };

/**
 * The links of a text the forum shows as it is written, but for runs of blank space, which any
 * page joins: nothing but paragraphs of plain text, with line breaks and bare links, each shown as
 * the address it goes to. `undefined` when the forum reads anything else in it: a mark, a code, a
 * list, a heading, a quote, a rule or a link with a text of its own.
 */
export const linksIfAsWritten = (text: string): string[] | undefined => {
  const links: string[] = [];
  // Children.toArray: one child or many, the same list.
  for (const block of Children.toArray(Markdown({ content: text }).props.children)) {
    if (!isValidElement<ElementNode>(block) || block.type !== 'p') return undefined;
    for (const node of Children.toArray(block.props.children)) {
      if (typeof node === 'string') continue;
      if (!isValidElement<ElementNode>(node)) return undefined;
      if (node.type === 'br') continue;
      if (node.props.href === undefined || node.props.children !== node.props.href) {
        return undefined;
      }
      links.push(node.props.href);
    }
  }
  return links;
};
