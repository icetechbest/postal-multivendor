/**
 * Delivery time estimate shown to the customer ("arrives in 18-24 min").
 *
 * The old value was fixed once, when the order was placed (the restaurant's quoted delivery time), and never
 * moved again: not when the admin took minutes to confirm, not when the restaurant was slow, not with the
 * distance to the customer. This one is recomputed every time the order is read, from where the order really is:
 *
 *   waiting for the admin  -> confirmation wait + preparing + rider pickup + trip to the customer
 *   accepted (no rider)    -> what is left of the preparation + rider pickup + trip
 *   assigned               -> the later of "food ready" and "rider reaches the restaurant" + trip
 *   picked up              -> trip from the rider's live position to the customer
 *
 * Every number can be tuned with an environment variable, no code change.
 */

type Coords = [number, number]; // [longitude, latitude], the order MongoDB stores

const num = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const settings = () => ({
  speedKmh: num(process.env.ETA_SPEED_KMH, 22), // average city speed of a delivery rider
  roadFactor: num(process.env.ETA_ROAD_FACTOR, 1.35), // roads are longer than the straight line
  adminConfirmMinutes: num(process.env.ETA_ADMIN_CONFIRM_MINUTES, 3), // usual wait for the admin to confirm
  dispatchMinutes: num(process.env.ETA_DISPATCH_MINUTES, 4), // finding / reaching a rider when none is assigned yet
  handoverMinutes: num(process.env.ETA_HANDOVER_MINUTES, 3), // collecting the order at the restaurant
  dropoffMinutes: num(process.env.ETA_DROPOFF_MINUTES, 2), // handing it over at the door
  defaultPrepMinutes: num(process.env.DEFAULT_PREPARATION_MINUTES, 20),
  fallbackTripMinutes: num(process.env.ETA_FALLBACK_TRIP_MINUTES, 15), // when a position is unknown
  customShoppingMinutes: num(process.env.ETA_CUSTOM_SHOPPING_MINUTES, 25), // rider buys the goods ("order anything")
});

const TERMINAL = new Set(['DELIVERED', 'COMPLETED', 'CANCELLED', 'CANCELLEDBYREST']);
const MINUTE = 60_000;

const toRad = (degrees: number) => (degrees * Math.PI) / 180;

export const distanceKm = (a: Coords, b: Coords): number => {
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.sin(dLon / 2) ** 2 * Math.cos(toRad(a[1])) * Math.cos(toRad(b[1]));
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

/** A usable [lng, lat] pair, or null. [0, 0] is the "never set" default of the User model. */
export const coordsOf = (place: any): Coords | null => {
  const raw = place?.location?.coordinates ?? place?.coordinates;
  if (!Array.isArray(raw) || raw.length < 2) return null;
  const lng = Number(raw[0]);
  const lat = Number(raw[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  if (lat === 0 && lng === 0) return null;
  return [lng, lat];
};

const dateMs = (value: unknown): number | null => {
  if (!value) return null;
  const ms = new Date(value as any).getTime();
  return Number.isFinite(ms) ? ms : null;
};

export interface EtaInput {
  order: any;
  restaurant?: any;
  rider?: any;
  now?: Date;
}

/**
 * Minutes of driving between two points; `fallback` when either position is unknown.
 */
const tripMinutes = (from: Coords | null, to: Coords | null, fallback: number): number => {
  if (!from || !to) return fallback;
  const s = settings();
  const km = distanceKm(from, to) * s.roadFactor;
  return Math.max(1, (km / s.speedKmh) * 60);
};

/** The moment the order is expected to reach the customer (or be ready, for pickup). Null when finished. */
export const estimateOrderEta = ({ order, restaurant, rider, now = new Date() }: EtaInput): Date | null => {
  const status = String(order?.orderStatus || order?.status || '');
  if (!status || TERMINAL.has(status)) return null;

  const s = settings();
  const nowMs = now.getTime();
  const isPickup = Boolean(order.isPickedUp);
  const isCustom = Boolean(order.isCustomOrder);

  const storeAt = coordsOf(restaurant);
  const customerAt = coordsOf(order.deliveryAddress);
  const riderAt = coordsOf(rider);
  const trip = tripMinutes(storeAt, customerAt, s.fallbackTripMinutes);

  // Preparation time: the restaurant's own number. While the order waits for the admin, `preparationTime`
  // still holds the restaurant's quoted *delivery* time, so it is only trusted once the order was confirmed.
  const confirmed = status !== 'AWAITING_ADMIN';
  const restaurantPrep = Number(restaurant?.preparationTime);
  const prep =
    confirmed && Number(order.preparationTime) > 0
      ? Number(order.preparationTime)
      : restaurantPrep > 0
        ? restaurantPrep
        : s.defaultPrepMinutes;

  const createdMs = dateMs(order.createdAt) ?? nowMs;
  const acceptedMs = dateMs(order.acceptedAt) ?? dateMs(order.adminConfirmedAt) ?? nowMs;
  const assignedMs = dateMs(order.assignedAt) ?? dateMs(order.riderAssignedAt) ?? acceptedMs;

  let etaMs: number;

  if (isCustom) {
    // "Order anything": the rider buys the goods first, so shopping replaces the restaurant's preparation.
    const shoppingLeft = Math.max(0, s.customShoppingMinutes - (nowMs - assignedMs) / MINUTE);
    const customTrip = tripMinutes(riderAt, customerAt, s.fallbackTripMinutes);
    if (status === 'PICKED') etaMs = nowMs + (customTrip + s.dropoffMinutes) * MINUTE;
    else if (status === 'AWAITING_ADMIN') {
      const wait = Math.max(1, s.adminConfirmMinutes - (nowMs - createdMs) / MINUTE);
      etaMs = nowMs + (wait + s.dispatchMinutes + s.customShoppingMinutes + customTrip + s.dropoffMinutes) * MINUTE;
    } else etaMs = nowMs + (shoppingLeft + customTrip + s.dropoffMinutes) * MINUTE;
  } else if (isPickup) {
    // The customer collects it: only the kitchen matters.
    if (status === 'AWAITING_ADMIN') {
      const wait = Math.max(1, s.adminConfirmMinutes - (nowMs - createdMs) / MINUTE);
      etaMs = nowMs + (wait + prep) * MINUTE;
    } else etaMs = Math.max(nowMs, acceptedMs + prep * MINUTE);
  } else if (status === 'AWAITING_ADMIN') {
    const wait = Math.max(1, s.adminConfirmMinutes - (nowMs - createdMs) / MINUTE);
    etaMs = nowMs + (wait + Math.max(prep, s.dispatchMinutes) + s.handoverMinutes + trip + s.dropoffMinutes) * MINUTE;
  } else if (status === 'PICKED') {
    // On the road: measure from the rider's live position (the restaurant if it was never reported).
    const remaining = tripMinutes(riderAt || storeAt, customerAt, s.fallbackTripMinutes);
    etaMs = nowMs + (remaining + s.dropoffMinutes) * MINUTE;
  } else {
    // ACCEPTED / ASSIGNED: the food is ready after `prep` minutes counted from acceptance; a rider must be there too.
    const readyMs = Math.max(nowMs, acceptedMs + prep * MINUTE);
    let pickupMs: number;
    if (status === 'ASSIGNED' && (rider || order.rider)) {
      const toStore = tripMinutes(riderAt, storeAt, s.dispatchMinutes);
      // A rider assigned a while ago and not yet moving is not "0 minutes away": count from the assignment.
      const arrivesMs = Math.max(nowMs + toStore * MINUTE, assignedMs + Math.min(toStore, s.dispatchMinutes) * MINUTE);
      pickupMs = Math.max(readyMs, arrivesMs);
    } else {
      pickupMs = readyMs + s.dispatchMinutes * MINUTE;
    }
    etaMs = pickupMs + (s.handoverMinutes + trip + s.dropoffMinutes) * MINUTE;
  }

  // Never in the past while the order is still open, and rounded up to a whole minute.
  etaMs = Math.max(etaMs, nowMs + MINUTE);
  return new Date(Math.ceil(etaMs / MINUTE) * MINUTE);
};
