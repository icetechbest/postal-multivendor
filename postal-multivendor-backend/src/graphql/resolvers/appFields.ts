import { Addon } from '../../models/Addon';
import { Category } from '../../models/Category';
import { Food } from '../../models/Food';
import { Order } from '../../models/Order';
import { Restaurant } from '../../models/Restaurant';
import { Review } from '../../models/Review';
import { User } from '../../models/User';
import { Zone } from '../../models/Zone';
import { Taxation } from '../../models/Taxation';
import { Address } from '../../models/Address';
import { ChatMessage } from '../../models/ChatMessage';
import { AuthContext } from '../../middleware/auth';
import config from '../../config';
import { estimateOrderEta } from '../../services/eta';
import { getReviewData, idOf } from './appHelpers';

// A populated document is used as is; a bare id is loaded. (ObjectId has an `_id` getter, so that test can't tell them apart.)
const loadDocument = async (value: any, model: any) => {
  if (!value) return null;
  if (typeof value === 'object' && ('name' in value || 'location' in value || 'preparationTime' in value)) return value;
  return model.findById(value).lean();
};

const reference = async (value: any, model: any) => {
  if (!value) return null;
  if (value._id) return value;
  return model.findById(value);
};

const adminValue = (parent: any, field: string, context: AuthContext) =>
  context.user?.role === 'ADMIN' ? parent[field] ?? null : null;

const restaurantShared = {
  orderId: (parent: any) => parent.orderId || idOf(parent._id),
  // Same rule placeOrder charges: the enabled global tax rate wins, otherwise the restaurant's own rate.
  tax: async (parent: any) => {
    const taxation = await Taxation.findOne({ enabled: true }).sort({ createdAt: 1 });
    return taxation ? taxation.taxationCharges : parent.tax ?? parent.salesTax ?? 0;
  },
  reviewAverage: (parent: any) => parent.reviewAverage ?? parent.rating ?? 0,
  password: () => null,
  enableNotification: (parent: any) => parent.enableNotification !== false,
  freeDelivery: (parent: any) => Boolean(parent.freeDelivery),
  acceptVouchers: (parent: any) => Boolean(parent.acceptVouchers),
  distanceWithCurrentLocation: (parent: any) => parent.distanceWithCurrentLocation ?? null,
};

export const appFieldResolvers: Record<string, any> = {
  User: {
    id: (parent: any) => idOf(parent._id || parent.id),
    userType: (parent: any) => parent.socialProvider || (parent.role === 'USER' ? 'email' : parent.role),
    phoneIsVerified: (parent: any) => parent.phoneIsVerified ?? parent.phoneVerified ?? false,
    emailIsVerified: (parent: any) => parent.emailIsVerified ?? parent.emailVerified ?? false,
    available: (parent: any) => parent.available ?? parent.isAvailable ?? false,
    image: (parent: any) => parent.image || parent.avatar || null,
    favourite: (parent: any) => (parent.favouriteRestaurants || parent.favourite || []).map(idOf),
    password: () => null,
    addresses: async (parent: any) => {
      if (!parent.addresses?.length) return [];
      if (parent.addresses[0]?._id) return parent.addresses;
      return Address.find({ _id: { $in: parent.addresses } });
    },
    favouriteRestaurants: async (parent: any) => {
      const values = parent.favouriteRestaurants || [];
      if (!values.length) return [];
      if (values[0]?._id) return values;
      return Restaurant.find({ _id: { $in: values }, isActive: true });
    },
    zone: async (parent: any) => parent.zone?._id ? parent.zone : parent.zone ? Zone.findById(parent.zone) : null,
    timeZone: (parent: any) => parent.timeZone ?? null,
    workSchedule: (parent: any) =>
      (parent.workSchedule || []).map((day: any) => ({
        day: day.day,
        enabled: Boolean(day.enabled),
        slots: (day.slots || []).map((slot: any) => ({ startTime: slot.startTime ?? null, endTime: slot.endTime ?? null })),
      })),
  },
  Address: {
    id: (parent: any) => idOf(parent._id || parent.id),
    selected: (parent: any) => parent.selected ?? parent.isSelected ?? false,
  },
  Restaurant: {
    ...restaurantShared,
    owner: async (parent: any) => reference(parent.owner, User),
    zone: async (parent: any) => parent.zone?._id ? parent.zone : parent.zone ? Zone.findById(parent.zone) : null,
    categories: async (parent: any) => {
      if (parent.categories?.length && parent.categories[0]?._id) return parent.categories;
      if (parent.categories?.length) return Category.find({ _id: { $in: parent.categories }, isActive: true });
      return Category.find({ restaurant: idOf(parent._id), isActive: true }).sort({ title: 1 });
    },
    addons: async (parent: any) => {
      const foods = await Food.find({ restaurant: idOf(parent._id), isActive: true }).select('variations.addons');
      const ids = Array.from(new Set(foods.flatMap((food) => food.variations.flatMap((variation) => (variation.addons || []).map(idOf)))));
      return ids.length ? Addon.find({ _id: { $in: ids }, isActive: true }) : [];
    },
    options: async (parent: any) => {
      const foods = await Food.find({ restaurant: idOf(parent._id), isActive: true }).select('variations.addons');
      const ids = Array.from(new Set(foods.flatMap((food) => food.variations.flatMap((variation) => (variation.addons || []).map(idOf)))));
      const addons = ids.length ? await Addon.find({ _id: { $in: ids }, isActive: true }) : [];
      const seen = new Set<string>();
      return addons.flatMap((addon) => addon.options).filter((option) => {
        const id = idOf(option._id);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
    },
    reviewData: (parent: any) => getReviewData(idOf(parent._id)),
  },
  RestaurantPreview: restaurantShared,
  Category: {
    id: (parent: any) => idOf(parent._id || parent.id),
    foods: async (parent: any) => Food.find({ category: idOf(parent._id), isActive: true }).sort({ isPopular: -1, orderCount: -1, title: 1 }),
  },
  Food: {
    id: (parent: any) => idOf(parent._id || parent.id),
    isOutOfStock: (parent: any) => parent.isOutOfStock ?? !parent.isAvailable,
    restaurant: async (parent: any) => reference(parent.restaurant, Restaurant),
    category: async (parent: any) => reference(parent.category, Category),
  },
  Variation: {
    id: (parent: any) => idOf(parent._id || parent.id),
    addons: (parent: any) => (parent.addons || []).map(idOf),
    isOutOfStock: (parent: any) => Boolean(parent.isOutOfStock),
  },
  Order: {
    id: (parent: any) => idOf(parent._id || parent.id),
    status: (parent: any) => parent.status || parent.orderStatus,
    orderKind: (parent: any) => (parent.isCustomOrder ? 'CUSTOM' : 'RESTAURANT'),
    isActive: (parent: any) => parent.isActive !== false,
    restaurant: async (parent: any) => reference(parent.restaurant, Restaurant),
    // Restaurants only see the customer's first name: no address, phone or email (the rider handles the customer).
    user: async (parent: any, _args: unknown, context: AuthContext) => {
      const customer = await reference(parent.user, User);
      if (customer && parent.__publicReview) {
        const digits = String(customer.phone || '').replace(/\D/g, '');
        return {
          _id: customer._id,
          id: idOf(customer._id),
          name: String(customer.name || '').trim().split(/\s+/)[0] || null,
          phone: digits.length >= 3 ? `***${digits.slice(-3)}` : null,
        };
      }
      if (customer && context?.user?.role === 'VENDOR') return { _id: customer._id, id: idOf(customer._id), name: customer.name };
      return customer;
    },
    deliveryAddress: (parent: any, _args: unknown, context: AuthContext) => (context?.user?.role === 'VENDOR' ? null : parent.deliveryAddress ?? null),
    rider: async (parent: any) => reference(parent.rider, User),
    review: async (parent: any) => reference(parent.review, Review),
    assignedAt: (parent: any) => parent.assignedAt || parent.riderAssignedAt || null,
    // Live estimate (see services/eta.ts): follows the order's real stage, the rider's position and the kitchen,
    // instead of the figure fixed when the order was placed. Falls back to that stored figure if it can't be computed.
    expectedTime: async (parent: any) => {
      try {
        const estimate = estimateOrderEta({
          order: parent,
          restaurant: await loadDocument(parent.restaurant, Restaurant),
          rider: parent.rider ? await loadDocument(parent.rider, User) : null,
        });
        if (estimate) return estimate;
      } catch (error) {
        console.warn('ETA estimate failed:', error instanceof Error ? error.message : error);
      }
      return parent.expectedTime || parent.estimatedDeliveryTime || null;
    },
    completionTime: (parent: any) => parent.completionTime || parent.completedAt || null,
    isRinged: (parent: any) => Boolean(parent.isRinged),
    isRiderRinged: (parent: any) => Boolean(parent.isRiderRinged),
    // The store/rider apps read `chat` straight off an order. Messages are stored in
    // ChatMessage; expose the latest 50 as the app's flat Chat shape.
    chat: async (parent: any) => {
      if (Array.isArray(parent.chat)) return parent.chat;
      const orderId = idOf(parent._id || parent.id);
      if (!orderId) return [];
      const messages = await ChatMessage.find({ order: orderId }).sort({ createdAt: 1 }).limit(50);
      return messages.map((message: any) => ({
        user: message.user?.name || message.user?.id || '',
        message: message.message,
        images: [],
        isActive: true,
      }));
    },
  },
  OrderItem: {
    id: (parent: any) => idOf(parent._id || parent.id),
    food: (parent: any) => idOf(parent.food),
  },
  Review: {
    // Public review lists show the reviewer's first name and the last 3 digits of the phone only
    // (see Order.user); the platform staff keep the full customer record.
    order: async (parent: any, _args: unknown, context: AuthContext) => {
      const order = await reference(parent.order, Order);
      if (!order || ['ADMIN', 'STAFF'].includes(context?.user?.role as string)) return order;
      const plain = typeof (order as any).toObject === 'function' ? (order as any).toObject() : { ...(order as any) };
      plain.__publicReview = true;
      return plain;
    },
    restaurant: async (parent: any) => reference(parent.restaurant, Restaurant),
  },
  Coupon: {
    title: (parent: any) => parent.title || parent.code,
    enabled: (parent: any) => parent.enabled ?? parent.isEnabled ?? false,
  },
  Configuration: {
    password: (parent: any, _args: unknown, context: AuthContext) => adminValue(parent, 'password', context),
    twilioAuthToken: (parent: any, _args: unknown, context: AuthContext) => adminValue(parent, 'twilioAuthToken', context),
    firebaseKey: (parent: any, _args: unknown, context: AuthContext) => adminValue(parent, 'firebaseKey', context),
    testOtp: (parent: any) => config.env === 'production' ? null : parent.testOtp ?? null,
    // Delivery fee inputs used by placeOrder, so the app can show the same fee it will be charged.
    deliveryRatePerKm: () => config.delivery.ratePerKm,
    deliveryMinFee: () => config.delivery.minFee,
    // "Order anything" and transfer payments (InstaPay / Vodafone Cash): the admin sets these through
    // savePaymentTransferConfiguration. Transfers stay off until an account is filled in.
    customOrdersEnabled: (parent: any) => parent.customOrdersEnabled ?? true,
    customOrderBaseFee: (parent: any) => parent.customOrderBaseFee ?? config.customOrder.baseFee,
    customOrderExtraStopFee: (parent: any) => parent.customOrderExtraStopFee ?? config.customOrder.extraStopFee,
    instapayEnabled: (parent: any) => Boolean(parent.instapayEnabled && parent.instapayAddress),
    instapayAddress: (parent: any) => parent.instapayAddress ?? null,
    instapayAccountName: (parent: any) => parent.instapayAccountName ?? null,
    vodafoneCashEnabled: (parent: any) => Boolean(parent.vodafoneCashEnabled && parent.vodafoneCashNumber),
    vodafoneCashNumber: (parent: any) => parent.vodafoneCashNumber ?? null,
    vodafoneCashAccountName: (parent: any) => parent.vodafoneCashAccountName ?? null,
  },
  CoinTransaction: {
    orderKind: async (parent: any) => {
      if (!parent.order) return null;
      const order: any = await Order.findById(parent.order).select('isCustomOrder');
      return order ? (order.isCustomOrder ? 'CUSTOM' : 'RESTAURANT') : null;
    },
  },
};
