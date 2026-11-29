let cached;

function getSpeechModule() {
  if (cached !== undefined) return cached;
  try {
    cached = require('expo-speech-recognition').ExpoSpeechRecognitionModule || null;
  } catch {
    cached = null;
  }
  return cached;
}

export function isVoiceAvailable() {
  return Boolean(getSpeechModule());
}

export async function startVoiceSearch({ onPartial, onFinal, onEnd, onError }) {
  const Speech = getSpeechModule();
  if (!Speech) throw new Error('voice-unavailable');

  const permission = await Speech.requestPermissionsAsync();
  if (!permission.granted) throw new Error('voice-permission');

  const subscriptions = [];
  const cleanup = () => subscriptions.forEach((s) => s.remove());

  subscriptions.push(
    Speech.addListener('result', (event) => {
      const text = event.results?.[0]?.transcript ?? '';
      if (event.isFinal) onFinal(text);
      else onPartial(text);
    }),
    Speech.addListener('end', () => {
      cleanup();
      onEnd();
    }),
    Speech.addListener('error', (event) => {
      cleanup();
      onError(event?.error || 'unknown');
    })
  );

  Speech.start({ lang: 'pt-BR', interimResults: true });

  return () => Speech.stop();
}