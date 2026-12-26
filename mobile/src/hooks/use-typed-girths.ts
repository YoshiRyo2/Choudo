import { useRef } from 'react';

import { usePause, type WhenUp } from './typing';
import type { BodyFormState } from './use-body-form';

export const GIRTH_FIELDS = ['chest', 'waist', 'hips'] as const;
export type GirthField = (typeof GIRTH_FIELDS)[number];

/**
 * When a measurement she types is saved: a good number once she pauses, any text once she leaves its field, and
 * neither with a finger down. Each field waits for itself, as she can be typing in the next before the press that
 * left the last one is over (the website's useTypedGirths). `save` hears each field once, and decides what a wrong or emptied one means.
 */
export function useTypedGirths(state: BodyFormState, save: (field: GirthField) => void, whenUp: WhenUp) {
  const { form, errors } = state;
  /** Typed in, and not saved yet. */
  const waiting = useRef(new Set<GirthField>());

  function settle(fields: readonly GirthField[]) {
    for (const field of fields) if (waiting.current.delete(field)) save(field);
  }
  function saveGood() {
    settle([...waiting.current].filter((field) => form.overrides[field] !== '' && !errors[field]));
  }
  function leaveNow(field: GirthField) {
    state.leave(field);
    settle([field]);
  }
  function leaveAll() {
    [...waiting.current].forEach(leaveNow);
  }
  // What waits for a press, or for the page to close, needs what's typed by then.
  const now = useRef({ saveGood, leaveNow, leaveAll });
  now.current = { saveGood, leaveNow, leaveAll };
  const pause = usePause(saveGood, whenUp);

  return {
    ...state,
    edit(field: GirthField, ...typed: [Parameters<typeof state.edit>[1], boolean?]) {
      state.edit(field, ...typed);
      waiting.current.add(field);
      pause.restart();
    },
    leave: (field: GirthField) => whenUp(() => now.current.leaveNow(field)),
    leaveNow,
    /** Every field typed in, as if she had left it. This and `saveGood` go by what's typed when they're called. */
    leaveAll: () => now.current.leaveAll(),
    saveGood: () => now.current.saveGood(),
  };
}
