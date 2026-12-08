import { gql } from '@apollo/client';

export const GET_CONFIGURATION = gql`
  query getConfiguration {
    configuration {
      _id
      email
      emailName
      password
      enableEmail
      currency
      currencySymbol
      deliveryRate
      twilioAccountSid
      twilioAuthToken
      twilioPhoneNumber
      twilioEnabled
      skipWhatsAppOTP
      twilioWhatsAppNumber
      formEmail
      sendGridApiKey
      sendGridEnabled
      sendGridEmail
      sendGridEmailName
      sendGridPassword
      dashboardSentryUrl
      webSentryUrl
      apiSentryUrl
      customerAppSentryUrl
      restaurantAppSentryUrl
      riderAppSentryUrl
      mapTileUrl
      geocodingUrl
      routingUrl
      cloudinaryUploadUrl
      cloudinaryApiKey
      webAmplitudeApiKey
      appAmplitudeApiKey
      webClientID
      androidClientID
      iOSClientID
      expoClientID
      termsAndConditions
      privacyPolicy
      testOtp
      firebaseKey
      authDomain
      projectId
      storageBucket
      msgSenderId
      appId
      measurementId
      isPaidVersion
      skipEmailVerification
      skipMobileVerification
      costType
      vapidKey
      coinsEnabled
      coinsPerCurrencyUnit
      coinValue
      instapayEnabled
      instapayAddress
      instapayAccountName
      vodafoneCashEnabled
      vodafoneCashNumber
      vodafoneCashAccountName
    }
  }
`;

export const GET_WHATSAPP_STATUS = gql`
  query GET_WHATSAPP_STATUS {
    whatsappStatus {
      state
      phone
      pairingCode
      pairingExpiresAt
      lastError
    }
  }
`;
