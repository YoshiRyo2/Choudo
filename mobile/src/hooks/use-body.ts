import { useMemo } from 'react';
import type { BodyInput } from '@choudo/core/domain/body';
import { fullBody } from '@choudo/core/domain/sizes';

import { useRecord } from './use-record';

/**
 * The body the height and weight form edits, or null before it has both. Saving keeps what the form
 * doesn't show (the sizes she wears).
 */
export function useBody(): [BodyInput | null, (body: BodyInput) => void] {
  const [record, setRecord] = useRecord();
  const { overrides: _, ...rest } = record;
  return [useMemo(() => fullBody(record), [record]), (body) => setRecord({ ...rest, ...body })];
}
