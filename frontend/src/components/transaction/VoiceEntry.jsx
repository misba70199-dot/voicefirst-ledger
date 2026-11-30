/**
 * Voice transaction interface.
 * Realistic states: idle → requesting-permission → recording → processing → parsed → error
 * Integration boundary: clearly separated from UI.
 * When VITE_API_BASE_URL is not set, shows "unavailable" state.
 */
import { useState, useRef, useEffect } from 'react';
import { Mic, Square, AlertCircle, CheckCircle, WifiOff } from 'lucide-react';
import TransactionConfirm from './TransactionConfirm.jsx';
import { PrimaryButton, SecondaryButton } from '../ui/index.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { transcribeAudio, parseTranscript, VoiceUnavailableError } from '../../services/api.js';
import { generateId } from '../../utils/helpers.js';

const VOICE_STATES = {
  IDLE: 'idle',
  REQUESTING: 'requesting',
  RECORDING: 'recording',
  PROCESSING: 'processing',
  PARSED: 'parsed',
  CONFIRM: 'confirm',
  ERROR: 'error',
  UNAVAILABLE: 'unavailable',
};

const EXAMPLE_PHRASES = [
  '"Rahul bought groceries worth 500 rupees on credit."',
  '"Priya paid 1200 rupees."',
  '"Mohammed ne 650 ka udhar liya."',
  '"Anjali biscuit aur doodh ke liye 200 rupees credit pe liya."',
];

export default function VoiceEntry({ onDone }) {
  const { customers, addTransaction, showToast } = useApp();
  const [voiceState, setVoiceState] = useState(VOICE_STATES.IDLE);
  const [transcript, setTranscript] = useState('');
  const [parsed, setParsed] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [duration, setDuration] = useState(0);
  const [loading, setLoading] = useState(false);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  // Check API availability on mount & clean up media/timer on unmount
  useEffect(() => {
    const hasApi = !!import.meta.env.VITE_API_BASE_URL;
    if (!hasApi) {
      setVoiceState(VOICE_STATES.UNAVAILABLE);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
        mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  function startTimer() {
    setDuration(0);
    timerRef.current = setInterval(() => setDuration((d) => d + 1), 1000);
  }

  function stopTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  async function requestAndStart() {
    setVoiceState(VOICE_STATES.REQUESTING);
    setErrorMsg('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onstop = handleRecordingStop;
      recorder.start(100);
      mediaRecorderRef.current = recorder;
      setVoiceState(VOICE_STATES.RECORDING);
      startTimer();
    } catch (err) {
      if (err.name === 'NotAllowedError') {
        setErrorMsg('Microphone permission denied. Please allow microphone access in your browser settings.');
      } else {
        setErrorMsg(`Microphone error: ${err.message}`);
      }
      setVoiceState(VOICE_STATES.ERROR);
    }
  }

  function stopRecording() {
    stopTimer();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
    }
    setVoiceState(VOICE_STATES.PROCESSING);
  }

  async function handleRecordingStop() {
    const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
    try {
      const result = await transcribeAudio(blob);
      setTranscript(result.transcript);
      const parseResult = await parseTranscript(result.transcript);
      // Auto-match customer by name if present in local list
      const matched = customers.find((c) =>
        c.name.toLowerCase().includes((parseResult.customerName || '').toLowerCase())
      );
      setParsed({
        ...parseResult,
        customerId: matched?.id || '',
        customerName: matched?.name || parseResult.customerName || '',
      });
      setVoiceState(VOICE_STATES.PARSED);
    } catch (err) {
      if (err instanceof VoiceUnavailableError) {
        setVoiceState(VOICE_STATES.UNAVAILABLE);
      } else {
        setErrorMsg(`Processing failed: ${err.message}`);
        setVoiceState(VOICE_STATES.ERROR);
      }
    }
  }

  function handleUseParsed() {
    if (!parsed) return;
    setVoiceState(VOICE_STATES.CONFIRM);
  }

  async function handleConfirm() {
    if (!parsed) return;
    setLoading(true);
    try {
      const customer =
        customers.find((c) => c.id === parsed.customerId) ||
        customers.find((c) =>
          c.name.toLowerCase().includes((parsed.customerName || '').toLowerCase())
        );
      if (!customer) {
        setErrorMsg('Please select an existing customer before saving.');
        setVoiceState(VOICE_STATES.PARSED);
        return;
      }
      await addTransaction({
        id: generateId(),
        customerId: customer.id,
        customerName: customer.name,
        type: parsed.type || 'credit',
        amount: parsed.amount || 0,
        description: parsed.description || transcript,
        date: new Date().toISOString(),
        source: 'voice',
        synced: false,
      });
      showToast('Voice transaction saved to ledger.');
      onDone?.();
    } catch (err) {
      setErrorMsg(`Save failed: ${err.message}`);
      setVoiceState(VOICE_STATES.ERROR);
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    stopTimer();
    setVoiceState(VOICE_STATES.IDLE);
    setTranscript('');
    setParsed(null);
    setErrorMsg('');
    setDuration(0);
  }

  const formatDuration = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  // --- RENDER ---

  if (voiceState === VOICE_STATES.UNAVAILABLE) {
    return <VoiceUnavailableState />;
  }

  if (voiceState === VOICE_STATES.CONFIRM && parsed) {
    return (
      <TransactionConfirm
        transaction={{
          type: parsed.type || 'credit',
          amount: parsed.amount || 0,
          customerName: parsed.customerName,
          description: parsed.description || transcript,
          date: new Date().toISOString(),
        }}
        onConfirm={handleConfirm}
        onBack={() => setVoiceState(VOICE_STATES.PARSED)}
        loading={loading}
      />
    );
  }

  return (
    <div className="p-5 space-y-5">
      {/* Recording UI */}
      <div className="flex flex-col items-center gap-5 py-4">
        {/* Mic button */}
        <div className="relative">
          {voiceState === VOICE_STATES.RECORDING && (
            <>
              <div
                className="absolute inset-0 rounded-full ripple"
                style={{ backgroundColor: 'rgba(220, 38, 38, 0.15)' }}
              />
              <div
                className="absolute inset-0 rounded-full ripple"
                style={{ backgroundColor: 'rgba(220, 38, 38, 0.1)', animationDelay: '0.5s' }}
              />
            </>
          )}
          <button
            onClick={voiceState === VOICE_STATES.RECORDING ? stopRecording : requestAndStart}
            disabled={voiceState === VOICE_STATES.PROCESSING || voiceState === VOICE_STATES.REQUESTING}
            className="relative w-24 h-24 rounded-full flex items-center justify-center transition-all disabled:opacity-50"
            style={{
              backgroundColor:
                voiceState === VOICE_STATES.RECORDING ? '#DC2626' : '#173F35',
            }}
          >
            {voiceState === VOICE_STATES.RECORDING ? (
              <Square size={28} fill="white" stroke="none" className="mic-pulse" />
            ) : (
              <Mic size={32} style={{ color: '#fff' }} />
            )}
          </button>
        </div>

        {/* State label */}
        <div className="text-center">
          {voiceState === VOICE_STATES.IDLE && (
            <>
              <p className="text-base font-semibold" style={{ color: '#29332F' }}>
                Tap to Speak
              </p>
              <p className="text-sm mt-1" style={{ color: '#64716A' }}>
                Say the transaction in your language
              </p>
            </>
          )}
          {voiceState === VOICE_STATES.REQUESTING && (
            <p className="text-sm" style={{ color: '#64716A' }}>
              Requesting microphone access…
            </p>
          )}
          {voiceState === VOICE_STATES.RECORDING && (
            <>
              <p className="text-base font-semibold" style={{ color: '#DC2626' }}>
                Recording… {formatDuration(duration)}
              </p>
              <p className="text-sm" style={{ color: '#64716A' }}>
                Tap the stop button when done
              </p>
            </>
          )}
          {voiceState === VOICE_STATES.PROCESSING && (
            <p className="text-sm" style={{ color: '#64716A' }}>
              Processing your voice input…
            </p>
          )}
        </div>
      </div>

      {/* Parsed result (editable before confirming) */}
      {voiceState === VOICE_STATES.PARSED && parsed && (
        <div className="space-y-3 fade-in">
          <div
            className="p-3 rounded-lg text-sm italic"
            style={{ backgroundColor: '#F7F5EF', color: '#64716A' }}
          >
            <span className="font-medium not-italic" style={{ color: '#29332F' }}>Heard: </span>
            {transcript}
          </div>
          <div
            className="rounded-xl border p-4 space-y-3"
            style={{ borderColor: '#E7E9E5' }}
          >
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#64716A' }}>
              Extracted Details (Review & Edit)
            </p>
            <div>
              <label className="block text-xs mb-1" style={{ color: '#64716A' }}>Customer</label>
              <select
                value={parsed.customerId || ''}
                onChange={(e) => {
                  const chosen = customers.find((c) => c.id === e.target.value);
                  setParsed((p) => ({
                    ...p,
                    customerId: chosen?.id || '',
                    customerName: chosen?.name || p.customerName,
                  }));
                }}
                className="w-full px-3 py-1.5 rounded-lg border text-sm bg-white"
                style={{ borderColor: '#E7E9E5', color: '#29332F' }}
              >
                <option value="">Select customer…</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {!parsed.customerId && parsed.customerName && (
                <p className="text-[11px] mt-1" style={{ color: '#D97706' }}>
                  Heard &ldquo;{parsed.customerName}&rdquo; — please match to a customer.
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs mb-1" style={{ color: '#64716A' }}>Amount (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={parsed.amount ?? ''}
                  onChange={(e) => setParsed((p) => ({ ...p, amount: parseFloat(e.target.value) || 0 }))}
                  className="w-full px-3 py-1.5 rounded-lg border text-sm"
                  style={{ borderColor: '#E7E9E5', color: '#29332F' }}
                />
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: '#64716A' }}>Type</label>
                <select
                  value={parsed.type || 'credit'}
                  onChange={(e) => setParsed((p) => ({ ...p, type: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-lg border text-sm bg-white"
                  style={{ borderColor: '#E7E9E5', color: '#29332F' }}
                >
                  <option value="credit">Credit</option>
                  <option value="payment">Payment</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: '#64716A' }}>Description</label>
              <input
                type="text"
                value={parsed.description || ''}
                onChange={(e) => setParsed((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-1.5 rounded-lg border text-sm"
                style={{ borderColor: '#E7E9E5', color: '#29332F' }}
              />
            </div>
          </div>
          <div className="flex gap-3">
            <SecondaryButton onClick={reset} className="flex-1">
              Try Again
            </SecondaryButton>
            <PrimaryButton
              onClick={handleUseParsed}
              disabled={!parsed.amount || parsed.amount <= 0 || !parsed.customerId}
              className="flex-1"
            >
              <CheckCircle size={16} />
              Looks Good
            </PrimaryButton>
          </div>
        </div>
      )}

      {/* Error */}
      {voiceState === VOICE_STATES.ERROR && (
        <div className="space-y-3 fade-in">
          <div
            className="flex items-start gap-3 p-4 rounded-xl"
            style={{ backgroundColor: '#FEF2F2' }}
          >
            <AlertCircle size={18} style={{ color: '#DC2626' }} className="flex-shrink-0 mt-0.5" />
            <p className="text-sm" style={{ color: '#DC2626' }}>
              {errorMsg}
            </p>
          </div>
          <SecondaryButton onClick={reset} className="w-full">
            Try Again
          </SecondaryButton>
        </div>
      )}

      {/* Example phrases (idle only) */}
      {voiceState === VOICE_STATES.IDLE && (
        <div className="space-y-2">
          <p className="text-xs font-medium" style={{ color: '#64716A' }}>
            Try saying:
          </p>
          {EXAMPLE_PHRASES.map((phrase, i) => (
            <div
              key={i}
              className="px-3 py-2 rounded-lg text-xs"
              style={{ backgroundColor: '#F7F5EF', color: '#64716A', fontStyle: 'italic' }}
            >
              {phrase}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function VoiceUnavailableState() {
  return (
    <div className="p-6 flex flex-col items-center gap-4 text-center">
      <div
        className="w-16 h-16 rounded-2xl flex items-center justify-center"
        style={{ backgroundColor: '#FEF3C7' }}
      >
        <WifiOff size={28} style={{ color: '#D97706' }} />
      </div>
      <div>
        <h3 className="text-base font-semibold mb-1" style={{ color: '#29332F' }}>
          Voice Service Not Configured
        </h3>
        <p className="text-sm" style={{ color: '#64716A' }}>
          The voice recognition backend is not connected. Set{' '}
          <code
            className="px-1 py-0.5 rounded text-xs"
            style={{ backgroundColor: '#F7F5EF', color: '#173F35' }}
          >
            VITE_API_BASE_URL
          </code>{' '}
          in your <code className="px-1 py-0.5 rounded text-xs" style={{ backgroundColor: '#F7F5EF', color: '#173F35' }}>.env.local</code>{' '}
          to enable voice transactions.
        </p>
      </div>
      <div
        className="w-full rounded-xl p-4 text-left space-y-1"
        style={{ backgroundColor: '#F7F5EF' }}
      >
        <p className="text-xs font-semibold" style={{ color: '#29332F' }}>
          In the meantime, use Quick Entry:
        </p>
        <p className="text-xs" style={{ color: '#64716A' }}>
          Tap the <strong>Quick Entry</strong> button in the top bar or dashboard to record transactions manually with the numeric keypad.
        </p>
      </div>
    </div>
  );
}
