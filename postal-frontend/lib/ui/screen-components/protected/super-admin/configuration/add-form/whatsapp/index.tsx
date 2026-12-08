'use client';
// Core
import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';

// Hooks
import useToast from '@/lib/hooks/useToast';

// GraphQL
import {
  GET_WHATSAPP_STATUS,
  WHATSAPP_DISCONNECT,
  WHATSAPP_REQUEST_PAIRING,
  WHATSAPP_SEND_TEST,
} from '@/lib/api/graphql';

interface IWhatsAppStatus {
  state: 'disconnected' | 'connecting' | 'pairing' | 'connected';
  phone?: string | null;
  pairingCode?: string | null;
  pairingExpiresAt?: string | null;
  lastError?: string | null;
}

const inputClass =
  'h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm focus:outline-none dark:border-dark-600 dark:bg-transparent';
const buttonClass =
  'h-10 rounded-lg px-5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50';

const STATE_STYLES: Record<IWhatsAppStatus['state'], { label: string; className: string }> = {
  connected: { label: 'Connected', className: 'bg-green-100 text-green-800' },
  connecting: { label: 'Connecting…', className: 'bg-amber-100 text-amber-800' },
  pairing: { label: 'Waiting for the code to be entered', className: 'bg-blue-100 text-blue-800' },
  disconnected: { label: 'Not connected', className: 'bg-gray-200 text-gray-700' },
};

/**
 * Links an ordinary WhatsApp number to the server with a pairing code (no QR). Once connected, registration
 * verification codes (OTP) are sent from that number.
 */
const WhatsAppSetup = () => {
  const { showToast } = useToast();
  const [phone, setPhone] = useState('');
  const [testPhone, setTestPhone] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);

  const { data, refetch } = useQuery<{ whatsappStatus: IWhatsAppStatus }>(
    GET_WHATSAPP_STATUS,
    { pollInterval: 3000, fetchPolicy: 'network-only' }
  );
  const status = data?.whatsappStatus;

  const [requestPairing, { loading: requesting }] = useMutation(
    WHATSAPP_REQUEST_PAIRING
  );
  const [disconnect, { loading: disconnecting }] = useMutation(WHATSAPP_DISCONNECT);
  const [sendTest, { loading: sendingTest }] = useMutation(WHATSAPP_SEND_TEST);

  // Countdown of the pairing code.
  useEffect(() => {
    if (!status?.pairingExpiresAt) {
      setSecondsLeft(0);
      return;
    }
    const expiresAt = new Date(status.pairingExpiresAt).getTime();
    const tick = () =>
      setSecondsLeft(Math.max(0, Math.round((expiresAt - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [status?.pairingExpiresAt]);

  const errorMessage = (error: unknown) =>
    (error as { graphQLErrors?: { message: string }[]; message?: string })
      ?.graphQLErrors?.[0]?.message ||
    (error as { message?: string })?.message ||
    'Something went wrong';

  const onRequest = async () => {
    try {
      await requestPairing({ variables: { phone } });
      await refetch();
    } catch (error) {
      showToast({ type: 'error', title: 'Error!', message: errorMessage(error), duration: 4000 });
    }
  };

  const onDisconnect = async () => {
    if (!window.confirm('Disconnect this WhatsApp number? Codes will stop being sent from it.')) return;
    try {
      await disconnect();
      await refetch();
      showToast({ type: 'success', title: 'Success!', message: 'WhatsApp disconnected', duration: 3000 });
    } catch (error) {
      showToast({ type: 'error', title: 'Error!', message: errorMessage(error), duration: 4000 });
    }
  };

  const onTest = async () => {
    try {
      await sendTest({ variables: { phone: testPhone } });
      showToast({ type: 'success', title: 'Success!', message: 'Test message sent', duration: 3000 });
    } catch (error) {
      showToast({ type: 'error', title: 'Error!', message: errorMessage(error), duration: 4000 });
    }
  };

  const state = status?.state ?? 'disconnected';
  const badge = STATE_STYLES[state];

  return (
    <div className="mx-auto flex w-full flex-col overflow-hidden rounded-lg border sm:w-2/3">
      <div className="flex items-center justify-between bg-[#F4F4F5] p-4 dark:bg-dark-900">
        <span className="select-none text-lg font-bold">WhatsApp (verification codes)</span>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.className}`}>
          {badge.label}
        </span>
      </div>

      <div className="space-y-5 p-5">
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Link an ordinary WhatsApp number (not the Business API) with a pairing code. After that, the
          registration code (OTP) is sent to customers from this number.
        </p>

        {state === 'connected' ? (
          <>
            <p className="text-sm">
              Linked number: <b dir="ltr">+{status?.phone}</b>
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                className={inputClass}
                dir="ltr"
                placeholder="Send a test message to: 01XXXXXXXXX"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
              />
              <button
                type="button"
                className={`${buttonClass} bg-black text-white`}
                disabled={!testPhone.trim() || sendingTest}
                onClick={onTest}
              >
                {sendingTest ? 'Sending…' : 'Send test'}
              </button>
            </div>
            <button
              type="button"
              className={`${buttonClass} border border-red-500 text-red-600`}
              disabled={disconnecting}
              onClick={onDisconnect}
            >
              {disconnecting ? 'Disconnecting…' : 'Disconnect number'}
            </button>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-[500]">WhatsApp number (with country code)</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  className={inputClass}
                  dir="ltr"
                  placeholder="201012345678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
                <button
                  type="button"
                  className={`${buttonClass} bg-black text-white`}
                  disabled={!phone.trim() || requesting}
                  onClick={onRequest}
                >
                  {requesting ? 'Getting code…' : 'Get pairing code'}
                </button>
              </div>
              <span className="text-xs text-gray-500">
                Digits only, e.g. 201012345678. A number starting with 01 is treated as Egyptian.
              </span>
            </div>

            {status?.pairingCode && secondsLeft > 0 && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-center dark:bg-transparent">
                <p className="text-sm">Enter this code in WhatsApp on that phone:</p>
                <p className="my-2 select-all text-3xl font-extrabold tracking-widest" dir="ltr">
                  {status.pairingCode}
                </p>
                <p className="text-xs text-gray-600 dark:text-gray-300">
                  WhatsApp → Settings → Linked devices → Link a device → “Link with phone number
                  instead”. Expires in {secondsLeft}s.
                </p>
              </div>
            )}

            {status?.lastError && state !== 'pairing' && (
              <p className="text-sm text-red-600">{status.lastError}</p>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default WhatsAppSetup;
