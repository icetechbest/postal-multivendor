import { ReactNode } from 'react';
import { IGlobalProps } from './global.interface';

export interface IConfigurationContextProps extends IGlobalProps {}

export interface IConfiguration {
  _id: string;
  pushToken?: string;
  webClientID?: string;
  mapTileUrl?: string;
  geocodingUrl?: string;
  routingUrl?: string;
  webAmplitudeApiKey?: string;
  appAmplitudeApiKey?: string;
  webSentryUrl?: string;
  apiSentryUrl?: string;
  customerAppSentryUrl?: string;
  restaurantAppSentryUrl?: string;
  riderAppSentryUrl?: string;
  skipEmailVerification?: boolean;
  skipMobileVerification?: boolean;
  skipWhatsAppOTP?: boolean;
  currency?: string;
  currencySymbol?: string;
  deliveryRate: number;
  twilioEnabled: boolean;
  twilioAccountSid?: string;
  twilioAuthToken?: string;
  twilioPhoneNumber?: string;
  twilioWhatsAppNumber?: string;
  firebaseKey?: string;
  appId?: string;
  authDomain?: string;
  storageBucket?: string;
  msgSenderId?: string;
  measurementId?: string;
  projectId?: string;
  dashboardSentryUrl?: string;
  cloudinaryUploadUrl?: string;
  cloudinaryApiKey?: string;
  vapidKey?: string;
  isPaidVersion?: boolean;
  email?: string;
  emailName?: string;
  password?: string;
  enableEmail?: boolean;
  formEmail?: string;
  sendGridApiKey?: string;
  sendGridEnabled?: boolean;
  sendGridEmail?: string;
  sendGridEmailName?: string;
  sendGridPassword?: string;
  androidClientID?: string;
  iOSClientID?: string;
  expoClientID?: string;
  termsAndConditions?: string;
  privacyPolicy?: string;
  testOtp?: string;
  enableRiderDemo?: boolean;
  enableRestaurantDemo?: boolean;
  enableAdminDemo?: boolean;
  costType?: string;
  coinsEnabled?: boolean;
  coinsPerCurrencyUnit?: number;
  coinValue?: number;
  instapayEnabled?: boolean;
  instapayAddress?: string;
  instapayAccountName?: string;
  vodafoneCashEnabled?: boolean;
  vodafoneCashNumber?: string;
  vodafoneCashAccountName?: string;
}

export interface IConfigurationUnresolved {
  currency: string;
  currencySymbol: string;
  deliveryRate: number;
}

export interface IConfigurationProviderProps {
  children: ReactNode;
}

export interface IFirebaseConfig {
  FIREBASE_AUTH_DOMAIN: string | undefined;
  FIREBASE_KEY: string | undefined;
  FIREBASE_PROJECT_ID: string | undefined;
  FIREBASE_STORAGE_BUCKET: string | undefined;
  FIREBASE_MSG_SENDER_ID: string | undefined;
  FIREBASE_APP_ID: string | undefined;
  FIREBASE_MEASUREMENT_ID: string | undefined;
}
