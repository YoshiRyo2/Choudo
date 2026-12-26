import type { ScrollViewInstance } from 'react-native';

/** Scrolls a list down by `distance` from where it is, wherever that is. */
export function scrollOn(view: ScrollViewInstance, distance: number, animated: boolean) {
  view.getNativeScrollRef()?.measureInWindow((_x, frame) =>
    view.getInnerViewRef()?.measureInWindow((_innerX, content) => view.scrollTo({ y: frame - content + distance, animated })),
  );
}
