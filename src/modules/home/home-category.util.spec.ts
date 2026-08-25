import { collectCategoryAndDescendantIds } from './home-category.util';

describe('collectCategoryAndDescendantIds', () => {
  const categories = [
    { id: 'root', parentId: null },
    { id: 'acs', parentId: 'root' },
    { id: 'split', parentId: 'acs' },
    { id: 'window', parentId: 'acs' },
    { id: 'tvs', parentId: 'root' },
  ];

  it('includes the root even when it has no children', () => {
    expect(collectCategoryAndDescendantIds('tvs', categories)).toEqual(['tvs']);
  });

  it('includes nested descendants', () => {
    expect(collectCategoryAndDescendantIds('acs', categories)).toEqual([
      'acs',
      'split',
      'window',
    ]);
  });

  it('starts from a missing root id without looping', () => {
    expect(collectCategoryAndDescendantIds('gone', categories)).toEqual(['gone']);
  });
});
