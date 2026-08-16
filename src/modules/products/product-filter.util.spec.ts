import { ProductStatus } from '../../generated/prisma/client';
import {
  buildCatalogWhere,
  parseAttrFilters,
  toStringArray,
} from './product-filter.util';

describe('toStringArray', () => {
  it('splits comma-separated values and trims', () => {
    expect(toStringArray('a, b, ,c')).toEqual(['a', 'b', 'c']);
  });

  it('accepts repeated query values', () => {
    expect(toStringArray(['gree', 'haier'])).toEqual(['gree', 'haier']);
  });
});

describe('parseAttrFilters', () => {
  it('parses nested query objects from attrs[capacity]=1.5-ton', () => {
    expect(
      parseAttrFilters({
        capacity: '1.5-ton',
        type: ['split', 'cassette'],
      }),
    ).toEqual({
      capacity: ['1.5-ton'],
      type: ['split', 'cassette'],
    });
  });

  it('parses pipe-delimited fallback strings', () => {
    expect(
      parseAttrFilters('capacity:1.5-ton|capacity:2.0-ton|type:split'),
    ).toEqual({
      capacity: ['1.5-ton', '2.0-ton'],
      type: ['split'],
    });
  });

  it('returns undefined for empty input', () => {
    expect(parseAttrFilters(undefined)).toBeUndefined();
    expect(parseAttrFilters('')).toBeUndefined();
    expect(parseAttrFilters({})).toBeUndefined();
  });
});

describe('buildCatalogWhere', () => {
  it('ANDs different attributes and ORs values within one attribute', () => {
    const where = buildCatalogWhere({
      categoryId: 'cat-1',
      status: ProductStatus.ACTIVE,
      attrs: {
        capacity: ['1.5-ton', '2.0-ton'],
        type: ['split'],
      },
    });

    expect(where.AND).toEqual(
      expect.arrayContaining([
        { categoryId: 'cat-1' },
        { status: ProductStatus.ACTIVE },
        {
          attributeValues: {
            some: {
              attribute: { slug: 'capacity' },
              option: { value: { in: ['1.5-ton', '2.0-ton'] } },
            },
          },
        },
        {
          attributeValues: {
            some: {
              attribute: { slug: 'type' },
              option: { value: { in: ['split'] } },
            },
          },
        },
      ]),
    );
  });

  it('omits one attribute when computing facet counts', () => {
    const where = buildCatalogWhere({
      categoryId: 'cat-1',
      attrs: { capacity: ['1.5-ton'], type: ['split'] },
      excludeAttrSlug: 'capacity',
    });

    const and = where.AND as Array<Record<string, unknown>>;
    expect(JSON.stringify(and)).toContain('type');
    expect(JSON.stringify(and)).not.toContain('capacity');
  });
});
