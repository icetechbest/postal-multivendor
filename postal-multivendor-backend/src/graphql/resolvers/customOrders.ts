import config from '../../config';
import { AuthContext, requireAuth, requireRider } from '../../middleware/auth';
import { Order } from '../../models/Order';
import { generateOrderId } from '../../utils/crypto';
import { AuthorizationError, NotFoundError, ValidationError } from '../../utils/errors';
import { storeImageDataUrl } from './adminUsers';
import { idOf, publishOrderPlaced, publishOrderUpdate, validCoordinates } from './appHelpers';

/**
 * "Type whatever you want" orders (no restaurant) and the places (stops) the rider records on them.
 *
 * Flow: customer types the request -> admin confirms and picks a rider (adminConfirmOrder)
 * -> the rider buys at one or more places and records what he paid at each one (riderAddOrderStop)
 * -> the order total is recalculated -> the rider collects the total in cash and marks it delivered.
 */

const round2 = (value: number) => Math.round((Number(value) || 0) * 100) / 100;

const MAX_PAID_AMOUNT = 100_000;

/** Delivery price: the base price covers the first place, every extra place adds the extra-stop fee. */
export const customDeliveryFee = (stops: number, baseFee: number, extraStopFee = config.customOrder.extraStopFee): number =>
  round2(baseFee + extraStopFee * Math.max(0, stops - 1));

/** Recomputes amount, delivery price and total of a custom order from its stops. */
const recalculate = (order: any): void => {
  const stops: any[] = order.stops || [];
  const baseFee = Number.isFinite(order.customBaseFee) ? Number(order.customBaseFee) : config.customOrder.baseFee;
  order.orderAmount = round2(stops.reduce((sum, stop) => sum + (Number(stop.paidAmount) || 0), 0));
  order.deliveryCharges = customDeliveryFee(stops.length, baseFee);
  order.total = Math.max(
    0,
    round2(order.orderAmount + order.deliveryCharges + (order.tipping || 0) - (order.discount || 0) - (order.coinsDiscount || 0))
  );
};

/** The signed-in rider must own the order (admins may correct it), and it must still be in progress. */
const editableCustomOrder = async (id: string, context: AuthContext) => {
  requireRider(context);
  const order = await Order.findById(id);
  if (!order) throw new NotFoundError('Order');
  if (!order.isCustomOrder) throw new ValidationError('Places can only be recorded on custom orders');
  if (context.user!.role !== 'ADMIN' && idOf(order.rider) !== context.user!.userId) throw new AuthorizationError();
  if (!['ASSIGNED', 'PICKED'].includes(order.orderStatus)) {
    throw new ValidationError('Places can only be changed while the order is in progress');
  }
  return order;
};

const cleanUrl = (value?: string | null): string | undefined => {
  const url = value?.trim();
  if (!url) return undefined;
  if (url.length > 600 || !/^https?:\/\//i.test(url)) throw new ValidationError('Invalid receipt link');
  return url;
};

export const customOrderMutationResolvers = {
  /** Receipt photos (riders) and transfer screenshots (customers): the admin-only uploadImageToS3 is not open to them. */
  uploadReceiptImage: async (_parent: unknown, { image }: { image: string }, context: AuthContext) => {
    requireAuth(context);
    return storeImageDataUrl(image);
  },

  placeCustomOrder: async (
    _parent: unknown,
    args: { request: string; address: any; orderDate: string; tipping?: number | null },
    context: AuthContext
  ) => {
    requireAuth(context);
    const request = args.request?.trim();
    if (!request || request.length < 3) throw new ValidationError('Write what you want to order');
    if (request.length > 2000) throw new ValidationError('The request is too long (2000 characters at most)');

    const latitude = Number(args.address?.latitude);
    const longitude = Number(args.address?.longitude);
    if (!validCoordinates(latitude, longitude)) throw new ValidationError('Valid latitude and longitude are required');
    const orderDate = new Date(args.orderDate);
    if (Number.isNaN(orderDate.getTime())) throw new ValidationError('Invalid order date');

    const baseFee = config.customOrder.baseFee;
    const tipping = Math.max(0, Number(args.tipping) || 0);

    // The price of the goods is unknown until the rider buys them, so these orders are always paid in cash on delivery.
    const order = await Order.create({
      orderId: generateOrderId('CUS'),
      user: context.user!.userId,
      isCustomOrder: true,
      customRequest: request,
      customBaseFee: baseFee,
      items: [],
      deliveryAddress: {
        id: args.address._id,
        label: args.address.label,
        deliveryAddress: args.address.deliveryAddress,
        details: args.address.details || '',
        location: { type: 'Point', coordinates: [longitude, latitude] },
      },
      orderAmount: 0,
      deliveryCharges: baseFee,
      tipping,
      taxationAmount: 0,
      discount: 0,
      total: round2(baseFee + tipping),
      paymentMethod: 'COD',
      paymentStatus: 'PENDING',
      orderStatus: 'AWAITING_ADMIN',
      isPickedUp: false,
      // Shown to riders by older app versions that only know the "instructions" field.
      instructions: request,
      orderDate,
    } as any);
    return publishOrderPlaced(order._id);
  },

  riderAddOrderStop: async (
    _parent: unknown,
    args: { id: string; name: string; paidAmount: number; receiptUrl?: string | null; note?: string | null },
    context: AuthContext
  ) => {
    const order = await editableCustomOrder(args.id, context);
    const name = args.name?.trim();
    if (!name) throw new ValidationError('Write the name of the place');
    if (name.length > 120) throw new ValidationError('The place name is too long');
    const paidAmount = Number(args.paidAmount);
    if (!Number.isFinite(paidAmount) || paidAmount < 0 || paidAmount > MAX_PAID_AMOUNT) throw new ValidationError('Invalid amount');
    const note = args.note?.trim();
    if (note && note.length > 300) throw new ValidationError('The note is too long');
    if (order.stops.length >= config.customOrder.maxStops) {
      throw new ValidationError(`You can record at most ${config.customOrder.maxStops} places on one order`);
    }

    (order.stops as any).push({ name, paidAmount: round2(paidAmount), receiptUrl: cleanUrl(args.receiptUrl), note: note || undefined, createdAt: new Date() });
    recalculate(order);
    await order.save();
    return publishOrderUpdate(order._id, 'riderAddOrderStop');
  },

  riderRemoveOrderStop: async (_parent: unknown, args: { id: string; stopId: string }, context: AuthContext) => {
    const order = await editableCustomOrder(args.id, context);
    const stop = (order.stops as any).id(args.stopId);
    if (!stop) throw new NotFoundError('Place');
    (order.stops as any).pull(args.stopId);
    recalculate(order);
    await order.save();
    return publishOrderUpdate(order._id, 'riderRemoveOrderStop');
  },
};
