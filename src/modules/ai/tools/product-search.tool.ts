import type { FunctionTool } from 'openai/resources/responses/responses';

export const PRODUCT_SEARCH_TOOL_NAME = 'product_search';

export type ProductSearchToolInput = {
  budget?: number | null;
  category?: string | null;
  brand?: string | null;
  keywords?: string | null;
  limit?: number | null;
};

export type ProductSearchResultItem = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  description: string | null;
  price: number;
  salePrice: number | null;
  effectivePrice: number;
  stock: number;
  inStock: boolean;
  isFeatured: boolean;
  brand: { id: string; name: string; slug: string };
  category: { id: string; name: string; slug: string };
  thumbnailUrl: string | null;
};

export type ProductSearchToolOutput = {
  query: {
    budget: number | null;
    category: string | null;
    brand: string | null;
    keywords: string | null;
  };
  count: number;
  products: ProductSearchResultItem[];
};

export const productSearchToolDefinition: FunctionTool = {
  type: 'function',
  name: PRODUCT_SEARCH_TOOL_NAME,
  description:
    'Search the live electronics store catalog for relevant products. Use when the customer asks for product recommendations, comparisons, availability, or filtering by budget, category, brand, or keywords.',
  strict: true,
  parameters: {
    type: 'object',
    properties: {
      budget: {
        type: ['number', 'null'],
        description:
          'Maximum budget in store currency. Matches sale price when set, otherwise regular price.',
      },
      category: {
        type: ['string', 'null'],
        description:
          'Category name or slug to filter by (e.g. Laptops, Smartphones).',
      },
      brand: {
        type: ['string', 'null'],
        description: 'Brand name or slug to filter by (e.g. Apple, Samsung).',
      },
      keywords: {
        type: ['string', 'null'],
        description:
          'Free-text keywords such as gaming, OLED, wireless, 16GB RAM.',
      },
      limit: {
        type: ['number', 'null'],
        description: 'Max products to return (1-20). Defaults to 8.',
      },
    },
    required: ['budget', 'category', 'brand', 'keywords', 'limit'],
    additionalProperties: false,
  },
};
