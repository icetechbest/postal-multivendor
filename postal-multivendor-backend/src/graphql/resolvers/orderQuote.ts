import { AuthContext, requireAuth } from '../../middleware/auth';
import { ValidationError } from '../../utils/errors';
import { getCoinSettings } from '../../services/coins';
import { buildOrderQuote } from './appMutations';

const round2 = (value: number): number => Math.round(value * 100) / 100;

/**
 * orderQuote: the server's own price for a cart (items, coupon, tax, delivery by distance, coins).
 * The app shows these numbers, so what the customer sees (and transfers) is what placeOrder will charge.
 */
export const orderQuoteResolvers = {
  orderQuote: async (_parent: unknown, args: any, context: AuthContext) => {
    requireAuth(context);
    const quote = await buildOrderQuote(args);
    const coinsToUse = Math.max(0, Math.trunc(Number(args.coinsToUse) || 0));
    let coinsDiscount = 0;
    let maxCoins = 0;
    const coinSettings = await getCoinSettings();
    if (coinSettings.enabled && coinSettings.coinValue > 0) {
      maxCoins = Math.floor(quote.totalBeforeCoins / coinSettings.coinValue + 1e-9);
      if (coinsToUse > maxCoins) throw new ValidationError(`You can use at most ${maxCoins} coins on this order`);
      coinsDiscount = round2(coinsToUse * coinSettings.coinValue);
    } else if (coinsToUse > 0) {
      throw new ValidationError('Coins cannot be used right now');
    }
    return {
      orderAmount: quote.orderAmount,
      deliveryCharges: quote.deliveryCharges,
      taxationAmount: quote.taxationAmount,
      discount: round2(quote.discount),
      tipping: quote.tipping,
      coinsDiscount,
      maxCoins,
      total: Math.max(0, round2(quote.totalBeforeCoins - coinsDiscount)),
    };
  },
};
