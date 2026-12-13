import { itemAnchorId, itemHref, requestedItem } from './item-link';

describe('item links', () => {
  it('adds the item to the path, keeping the query it already had', () => {
    expect(itemHref('/videos', 'abc')).toBe('/videos?item=abc');
    expect(itemHref('/charlas?tab=externas', 'abc')).toBe('/charlas?tab=externas&item=abc');
    expect(itemHref('/lectura', 'a b&c')).toBe('/lectura?item=a+b%26c');
  });

  it('reads back the item a page was opened on', () => {
    expect(requestedItem(`?${itemHref('/lectura', 'a b&c').split('?')[1]}`)).toBe('a b&c');
    expect(requestedItem('?tab=externas')).toBeNull();
  });

  it('names the element a link lands on', () => {
    expect(itemAnchorId('rec-1')).toBe('item-rec-1');
  });
});
