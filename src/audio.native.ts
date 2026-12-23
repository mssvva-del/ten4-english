// Phone side of audio.ts. iOS records 16 kHz wav, Android records AAC: the server accepts both.
import { AudioModule, AudioPlayer, createAudioPlayer, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { File } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
let el: AudioPlayer | null = null, sub: { remove: () => void } | null = null;
const quiet = () => setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false, shouldPlayInBackground: false }).catch(() => {});
export async function play(mod: number, onEnd?: () => void) {
  stopPlay(); await quiet();
  try {
    if (el) el.replace(mod); else el = createAudioPlayer(mod);
    sub = el.addListener('playbackStatusUpdate', s => { if (s.didJustFinish) { sub?.remove(); sub = null; onEnd?.(); } }); el.play();
  } catch { onEnd?.(); }
}
export function stopPlay() { sub?.remove(); sub = null; try { el?.pause(); } catch {} Speech.stop(); }
export function speak(text: string) { stopPlay(); quiet().then(() => Speech.speak(text.replace(/[\[\]]/g, '').replace(/ \/ /g, ' or '), { language: 'en-US', rate: 0.9 })); }
export type Rec = { stop: () => Promise<{ b64: string; sec: number }>; cancel: () => void };
const OPT: any = { sampleRate: 16000, numberOfChannels: 1, isMeteringEnabled: true, ...(Platform.OS === 'ios'
  ? { extension: '.wav', bitRate: 256000, outputFormat: 'lpcm', audioQuality: 96, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false }
  : { extension: '.aac', bitRate: 48000, outputFormat: 'aac_adts', audioEncoder: 'aac' }) };
export async function record(onLevel: (v: number) => void): Promise<Rec> {
  if (!(await requestRecordingPermissionsAsync()).granted) throw new Error('denied');
  await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, shouldPlayInBackground: false });
  const r = new AudioModule.AudioRecorder(OPT); await r.prepareToRecordAsync(); r.record(); const t0 = Date.now();
  const k = setInterval(() => { try { onLevel(Math.max(0, Math.min(1, ((r.getStatus().metering ?? -60) + 50) / 45))); } catch {} }, 90);
  const drop = (uri: string | null) => { try { if (uri) new File(uri).delete(); } catch {} r.release(); };
  const end = async () => { clearInterval(k); const sec = (Date.now() - t0) / 1000; await r.stop(); await quiet(); return sec; };
  return {
    cancel: () => { end().catch(() => {}).then(() => drop(r.uri)); },
    stop: async () => { const sec = await end(), uri = r.uri; try { return { b64: await new File(uri!).base64(), sec }; } finally { drop(uri); } }, // the recording never stays on the phone
  };
}
