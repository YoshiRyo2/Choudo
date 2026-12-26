import { useWindowDimensions } from 'react-native';

/** From this text size on, fields and sizes side by side are too narrow for what they say. */
const STACKED_FROM = 1.6;
export const useStacked = () => useWindowDimensions().fontScale >= STACKED_FROM;
