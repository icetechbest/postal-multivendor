/* eslint-disable no-unused-vars */
'use client';

// Core
import { useContext } from 'react';

// Context
import { IConfiguration } from '@/lib/utils/interfaces';

// Interface
import { ConfigurationContext } from '@/lib/context/global/configuration.context';

// `.env` is git-ignored, so NEXT_PUBLIC_* may be missing at build time on the
// host (it then became "undefinedgraphql" -> a 404 served by Next itself).
// Always return a URL that ends with exactly one "/".
const FALLBACK_SERVER_URL = 'https://postal-multivendor-production-573f.up.railway.app';
const FALLBACK_WS_SERVER_URL = 'wss://postal-multivendor-production-573f.up.railway.app';
const withTrailingSlash = (url: string): string => `${url.trim().replace(/\/+$/, '')}/`;

export const useConfiguration = () => {
  const configuration: IConfiguration | undefined =
    useContext(ConfigurationContext);

  const GOOGLE_CLIENT_ID = configuration?.webClientID;
  const GOOGLE_CLIENT_ID_ANDRIOD = configuration?.androidClientID;
  const GOOGLE_CLIENT_ID_IOS = configuration?.iOSClientID;
  const GOOGLE_CLIENT_ID_EXPO = configuration?.expoClientID;
  const MAP_TILE_URL =
    configuration?.mapTileUrl ||
    process.env.NEXT_PUBLIC_MAP_TILE_URL ||
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const GEOCODING_URL =
    configuration?.geocodingUrl ||
    process.env.NEXT_PUBLIC_GEOCODING_URL ||
    'https://nominatim.openstreetmap.org';
  const ROUTING_URL =
    configuration?.routingUrl ||
    process.env.NEXT_PUBLIC_ROUTING_URL ||
    'https://router.project-osrm.org';
  const AMPLITUDE_API_KEY_WEB = configuration?.webAmplitudeApiKey;
  const AMPLITUDE_API_KEY_APP = configuration?.appAmplitudeApiKey;
  const COLORS = {};

  const SKIP_EMAIL_VERIFICATION = configuration?.skipEmailVerification;
  const SKIP_MOBILE_VERIFICATION = configuration?.skipMobileVerification;
  const SKIP_WHATSAPP_OTP = configuration?.skipWhatsAppOTP;
  const CURRENT_SYMBOL = configuration?.currencySymbol;
  const EMAIL_NAME = configuration?.emailName;
  const EMAIL = configuration?.email;
  const PASSWORD = configuration?.password;
  const ENABLE_EMAIL = configuration?.enableEmail;
  const DELIVERY_RATE = configuration?.deliveryRate;
  const COINS_ENABLED = configuration?.coinsEnabled ?? true;
  const COINS_PER_CURRENCY_UNIT = configuration?.coinsPerCurrencyUnit ?? 0.1;
  const COIN_VALUE = configuration?.coinValue ?? 0.5;
  const INSTAPAY_ENABLED = configuration?.instapayEnabled ?? false;
  const INSTAPAY_ADDRESS = configuration?.instapayAddress ?? '';
  const INSTAPAY_ACCOUNT_NAME = configuration?.instapayAccountName ?? '';
  const VODAFONE_CASH_ENABLED = configuration?.vodafoneCashEnabled ?? false;
  const VODAFONE_CASH_NUMBER = configuration?.vodafoneCashNumber ?? '';
  const VODAFONE_CASH_ACCOUNT_NAME = configuration?.vodafoneCashAccountName ?? '';
  const COST_TYPE = configuration?.costType || 'perKM';
  const TWILIO_ACCOUNT_SID = configuration?.twilioAccountSid;
  const TWILIO_AUTH_TOKEN = configuration?.twilioAuthToken;
  const TWILIO_PHONE_NUMBER = configuration?.twilioPhoneNumber;
  const TWILIO_WHATSAPP_NUMBER = configuration?.twilioWhatsAppNumber;
  const TWILIO_ENABLED = configuration?.twilioEnabled;
  const DASHBOARD_SENTRY_URL = configuration?.dashboardSentryUrl;
  const WEB_SENTRY_URL = configuration?.webSentryUrl;
  const API_SENTRY_URL = configuration?.apiSentryUrl;
  const CUSTOMER_APP_SENTRY_URL = configuration?.customerAppSentryUrl;
  const RESTAURANT_APP_SENTRY_URL = configuration?.restaurantAppSentryUrl;
  const RIDER_APP_SENTRY_URL = configuration?.riderAppSentryUrl;
  const CLOUDINARY_UPLOAD_URL = configuration?.cloudinaryUploadUrl;
  const CLOUDINARY_API_KEY = configuration?.cloudinaryApiKey;
  const FIREBASE_AUTH_DOMAIN = configuration?.authDomain;
  const FIREBASE_KEY = configuration?.firebaseKey;
  const FIREBASE_PROJECT_ID = configuration?.projectId;
  const FIREBASE_STORAGE_BUCKET = configuration?.storageBucket;
  const FIREBASE_MSG_SENDER_ID = configuration?.msgSenderId;
  const FIREBASE_APP_ID = configuration?.appId;
  const FIREBASE_MEASUREMENT_ID = configuration?.measurementId;
  const FIREBASE_VAPID_KEY = configuration?.vapidKey;
  const APP_TERMS = configuration?.termsAndConditions;
  const APP_PRIVACY = configuration?.privacyPolicy;
  const APP_TEST_OTP = configuration?.testOtp;
  const CURRENCY_CODE = configuration?.currency;
  const CURRENCY_SYMBOL = configuration?.currency;
  const ISPAID_VERSION = configuration?.isPaidVersion;

  return {
    SERVER_URL: withTrailingSlash(
      process.env.NEXT_PUBLIC_SERVER_URL || FALLBACK_SERVER_URL
    ),
    WS_SERVER_URL: withTrailingSlash(
      process.env.NEXT_PUBLIC_WS_SERVER_URL || FALLBACK_WS_SERVER_URL
    ),
    COLORS,

    // EMAIL CONFIG
    EMAIL_NAME,
    EMAIL,
    PASSWORD,
    ENABLE_EMAIL,

    // DELIVERY RATE
    DELIVERY_RATE,
    COINS_ENABLED,
    COINS_PER_CURRENCY_UNIT,
    COIN_VALUE,
    INSTAPAY_ENABLED,
    INSTAPAY_ADDRESS,
    INSTAPAY_ACCOUNT_NAME,
    VODAFONE_CASH_ENABLED,
    VODAFONE_CASH_NUMBER,
    VODAFONE_CASH_ACCOUNT_NAME,
    COST_TYPE,

    // TWILIO
    TWILIO_ACCOUNT_SID,
    TWILIO_AUTH_TOKEN,
    TWILIO_PHONE_NUMBER,
    TWILIO_ENABLED,
    SKIP_WHATSAPP_OTP,
    TWILIO_WHATSAPP_NUMBER,

    // SENTRY
    DASHBOARD_SENTRY_URL,
    WEB_SENTRY_URL,
    API_SENTRY_URL,
    CUSTOMER_APP_SENTRY_URL,
    RESTAURANT_APP_SENTRY_URL,
    RIDER_APP_SENTRY_URL,

    // OPENSTREETMAP
    MAP_TILE_URL,
    GEOCODING_URL,
    ROUTING_URL,

    // CLOUDINARY
    CLOUDINARY_UPLOAD_URL,
    CLOUDINARY_API_KEY,

    // GOOGLE CLIENT
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_ID_ANDRIOD,
    GOOGLE_CLIENT_ID_IOS,
    GOOGLE_CLIENT_ID_EXPO,

    // FIREBASE
    FIREBASE_KEY,
    FIREBASE_AUTH_DOMAIN,
    FIREBASE_PROJECT_ID,
    FIREBASE_STORAGE_BUCKET,
    FIREBASE_MSG_SENDER_ID,
    FIREBASE_APP_ID,
    FIREBASE_MEASUREMENT_ID,
    FIREBASE_VAPID_KEY,

    // APP CONFIG
    APP_TERMS,
    APP_PRIVACY,
    APP_TEST_OTP,

    // APP
    SKIP_EMAIL_VERIFICATION,
    SKIP_MOBILE_VERIFICATION,

    //CURRENCY
    CURRENCY_CODE,
    CURRENCY_SYMBOL,
    CURRENT_SYMBOL,

    // AMPLITUDE
    AMPLITUDE_API_KEY_WEB,
    AMPLITUDE_API_KEY_APP,

    // IS PAID VERSION
    ISPAID_VERSION,
  };
};
