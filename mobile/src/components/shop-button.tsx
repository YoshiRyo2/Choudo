import * as WebBrowser from 'expo-web-browser';
import { outboundUrl, type BrandProduct } from '@choudo/core/domain/links';
import { shopAtText } from '@choudo/core/ui-logic/brandText';
import { recordShop } from '@choudo/core/ui-logic/state/fitFeedback';

import { useFitFeedback } from '@/hooks/use-fit-feedback';

import { Button, type ButtonProps } from './button';

export interface ShopButtonProps {
  product: BrandProduct;
  /** The size to name: only one you can buy (itemText's shopButtonSize). */
  size?: string;
  variant?: ButtonProps['variant'];
  buttonSize?: ButtonProps['size'];
  stretch?: boolean;
  /** The shop's page opened over the app, then closed. */
  onPage?: (open: boolean) => void;
}

/**
 * "Shop at Edikted" ("Shop the S at Edikted"): the product's page, in the in-app browser. The tap is kept on the
 * phone (with the size it named), so the piece's item page can ask "How did it fit?".
 */
export function ShopButton({ product, size, variant = 'primary', buttonSize = 'md', stretch = false, onPage }: ShopButtonProps) {
  const [feedback, setFeedback] = useFitFeedback();
  return (
    <Button
      title={shopAtText(product, size)}
      variant={variant}
      size={buttonSize}
      stretch={stretch}
      onPress={() => {
        setFeedback(recordShop(feedback, product.id, size ?? null, new Date()));
        onPage?.(true);
        void WebBrowser.openBrowserAsync(outboundUrl(product))
          .catch(() => {})
          .then(() => onPage?.(false));
      }}
    />
  );
}
