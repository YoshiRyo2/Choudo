import * as WebBrowser from 'expo-web-browser';
import { outboundUrl, type BrandProduct } from '@choudo/core/domain/links';
import { shopAtText } from '@choudo/core/ui-logic/brandText';

import { Button, type ButtonProps } from './button';

export interface ShopButtonProps {
  product: BrandProduct;
  /** The size to name: only one you can buy (itemText's shopSize). */
  size?: string;
  variant?: ButtonProps['variant'];
  buttonSize?: ButtonProps['size'];
  stretch?: boolean;
  /** Hears the tap (the item page keeps it, to ask "How did it fit?"). */
  onShop?: () => void;
}

/** "Shop at Edikted" ("Shop the S at Edikted"): the product's page, in the in-app browser. */
export function ShopButton({ product, size, variant = 'primary', buttonSize = 'md', stretch = false, onShop }: ShopButtonProps) {
  return (
    <Button
      title={shopAtText(product, size)}
      variant={variant}
      size={buttonSize}
      stretch={stretch}
      onPress={() => {
        onShop?.();
        void WebBrowser.openBrowserAsync(outboundUrl(product)).catch(() => {});
      }}
    />
  );
}
