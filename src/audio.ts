// Web only for now. Native gets audio.native.ts with expo-audio when we build for the stores.
import { Asset } from 'expo-asset';
let el: HTMLAudioElement | null = null; // one element: iOS Safari keeps it unlocked after the first tap
export function play(mod: number, onEnd?: () => void) {
  el = el || new window.Audio(); speechSynthesis?.cancel();
  el.onended = onEnd || null; el.onerror = onEnd || null; el.src = Asset.fromModule(mod).uri;
  el.play().catch(() => onEnd?.());
}
export function stopPlay() { el?.pause(); window.speechSynthesis?.cancel(); }
export function speak(text: string) {
  stopPlay(); if (!window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text.replace(/[\[\]]/g, '').replace(/ \/ /g, ' or ')); u.lang = 'en-US'; u.rate = 0.9; speechSynthesis.speak(u);
}
export type Rec = { stop: () => Promise<{ b64: string; sec: number }>; cancel: () => void };
export async function record(onLevel: (v: number) => void): Promise<Rec> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const AC = window.AudioContext || (window as any).webkitAudioContext, ctx: AudioContext = new AC(); await ctx.resume();
  const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an);
  const buf = new Uint8Array(an.fftSize); let live = true;
  const tick = () => { if (!live) return; an.getByteTimeDomainData(buf); let s = 0; for (const x of buf) s += (x - 128) ** 2; onLevel(Math.min(1, Math.sqrt(s / buf.length) / 32)); setTimeout(tick, 70); }; tick();
  const mr = new MediaRecorder(stream), parts: Blob[] = []; mr.ondataavailable = e => parts.push(e.data); mr.start();
  const off = () => { live = false; stream.getTracks().forEach(t => t.stop()); };
  return {
    cancel: () => { try { mr.stop(); } catch {} off(); ctx.close(); },
    stop: () => new Promise((ok, bad) => {
      mr.onstop = async () => {
        off();
        try { const a = await ctx.decodeAudioData(await new Blob(parts, { type: mr.mimeType }).arrayBuffer()); ctx.close(); ok({ b64: await wav16k(a), sec: a.duration }); } catch (e) { bad(e); }
      }; mr.stop();
    }),
  };
}
async function wav16k(a: AudioBuffer) {
  const n = Math.min(Math.ceil(a.duration * 16000), 16000 * 31), off = new OfflineAudioContext(1, Math.max(1, n), 16000), s = off.createBufferSource();
  s.buffer = a; s.connect(off.destination); s.start(); const d = (await off.startRendering()).getChannelData(0);
  const v = new DataView(new ArrayBuffer(44 + d.length * 2)), w = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, d.length * 2, true);
  for (let i = 0; i < d.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
  return new Promise<string>(r => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(new Blob([v.buffer])); });
}
