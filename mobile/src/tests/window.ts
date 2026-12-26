import { Dimensions } from 'react-native';

const START = Dimensions.get('window');

/** An iPhone 15's window, at a text size: Jest's own is twice as large as usual. */
export const setTextSize = (fontScale: number) => Dimensions.set({ window: { width: 393, height: 852, scale: 3, fontScale } });
export const setWindowHeight = (height: number) => Dimensions.set({ window: { ...Dimensions.get('window'), height } });
export const resetWindow = () => Dimensions.set({ window: START });
