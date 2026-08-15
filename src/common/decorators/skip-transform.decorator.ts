import { SetMetadata } from '@nestjs/common';

export const SKIP_TRANSFORM_KEY = 'skipTransform';

/** Skip the global API envelope (used for SSE / raw streams). */
export const SkipTransform = () => SetMetadata(SKIP_TRANSFORM_KEY, true);
