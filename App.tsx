import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import C from './src/content.json';
import { LANGS, Lang, STR } from './src/strings';
import { SIGN, VOICE } from './src/assets';
import { Rec, play, record, speak, stopPlay } from './src/audio';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { NATIVE, accessUrl, cleanUrl, micSettings, onBack, open, openList, query, setPage } from './src/plat';
import { Access, PAY_ON, event, pay, send, Verdict, Reply } from './src/api';
import { ALL, CORE, dailyId, pickStop, today } from './src/logic';

const DAY = { bg: '#EDF0F2', card: '#FFFFFF', ink: '#11181D', dim: '#51606B', line: '#D3DADF', go: '#FFC21A', goInk: '#161200', ok: '#0B7A4B', mid: '#8A5A00', bad: '#B3341F' };
const NIGHT = { bg: '#0E1316', card: '#1A2227', ink: '#F2F5F6', dim: '#A3B1BA', line: '#2E3A41', go: '#FFC21A', goInk: '#161200', ok: '#4FD398', mid: '#FFC76B', bad: '#FF9180' };
type Theme = typeof DAY; type Trip = { from: string; to: string; cargo: string; company: string };
type Result = { id: string; verdict: Verdict };
const H = 'Head', EO = Easing.bezier(0.23, 1, 0.32, 1), OWN = { useNativeDriver: false };
const get = async <T,>(k: string, d: T): Promise<T> => { try { const v = await AsyncStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const put = (k: string, v: unknown) => AsyncStorage.setItem(k, JSON.stringify(v)).catch(() => {});

function Btn({ t, label, onPress, kind = 'main', disabled }: { t: Theme; label: string; onPress: () => void; kind?: 'main' | 'line' | 'text'; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [s.btn, kind === 'line' && { flexGrow: 1 }, kind === 'main' && { backgroundColor: t.go }, kind === 'line' && { borderWidth: 2, borderColor: t.line, backgroundColor: t.card }, kind === 'text' && s.btnText, { transform: [{ scale: pressed ? 0.97 : 1 }], opacity: disabled ? 0.5 : 1 }]}>
    <Text style={[s.btnLabel, { color: kind === 'main' ? t.goInk : t.ink }, kind === 'text' && { fontSize: 17, textDecorationLine: 'underline', color: t.dim }]}>{label}</Text></Pressable>;
}
function Rise({ children, k }: { children: React.ReactNode; k: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { v.setValue(0); Animated.timing(v, { toValue: 1, duration: 260, easing: EO, ...OWN }).start(); }, [k]);
  return <Animated.View style={{ gap: 16, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>{children}</Animated.View>;
}
// Voice bars: officer speaking (self-moving) or the driver's real microphone level.
function Bars({ color, level, on }: { color: string; level?: number; on: boolean }) {
  const [n, setN] = useState(0); useEffect(() => { if (!on || level !== undefined) return; const i = setInterval(() => setN(x => x + 1), 110); return () => clearInterval(i); }, [on, level === undefined]);
  return <View style={s.bars} aria-hidden>{Array.from({ length: 19 }, (_, i) => { const env = 1 - Math.abs(i - 9) / 12, w = level ?? (on ? 0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + n * 0.9)) : 0.06); return <View key={i} style={{ width: 6, height: 44, borderRadius: 3, backgroundColor: color, opacity: on ? 1 : 0.35, transform: [{ scaleY: Math.max(0.1, w * env) }] }} />; })}</View>;
}
function Board({ lines }: { lines: string[] }) {
  return <View style={s.board} accessibilityLabel={lines.join('. ')}>{lines.map(l => <Text key={l} style={s.boardText}>{l}</Text>)}</View>;
}

export default function App() { return <SafeAreaProvider><Main /></SafeAreaProvider>; }
function Main() {
  const inset = useSafeAreaInsets();
  const t = useColorScheme() === 'dark' ? NIGHT : DAY, { width } = useWindowDimensions();
  const [fontOk, fontErr] = useFonts({ [H]: require('./assets/fonts/RobotoCondensed_800ExtraBold.ttf') });
  const [lang, setLangS] = useState<Lang>('en'), [scr, setScr] = useState<'home' | 'stop' | 'result' | 'privacy' | 'price' | 'all' | 'list' | 'consent'>('home'), [agreed, setAgreed] = useState(!NATIVE);
  const [ids, setIds] = useState<string[]>([]), [i, setI] = useState(0), [res, setRes] = useState<Result[]>([]);
  const [done, setDone] = useState(false), [daily, setDaily] = useState(''), [seen, setSeen] = useState<string[]>([]);
  const [trip, setTrip] = useState<Trip>({ from: '', to: '', cargo: '', company: '' }), [loaded, setLoaded] = useState(false);
  const [acc, setAcc] = useState<Access | null>(null), [best, setBest] = useState<Record<string, Verdict>>({}), [note, setNote] = useState<'' | 'wait' | 'fail' | 'thanks'>('');
  const T = STR[lang], scroll = useRef<any>(null);
  useEffect(() => { (async () => {
    const q = query(), sys = q.get('lang') || await get('lang', '') || getLocales()[0]?.languageCode || 'en';
    const l = (STR as any)[sys] ? sys as Lang : 'en'; setLangS(l); if (NATIVE) setAgreed(await get('agreed', false));
    setDone(await get('done', false)); setDaily(await get('daily', '')); setSeen(await get('seen', [] as string[])); setTrip(await get('trip', trip)); setBest(await get('best', {}));
    const a = await get<Access | null>('acc', null), ok = a && a.end > Date.now(); if (ok) setAcc(a);
    const pid = q.get('payment_id') || q.get('access') || '', back = !!q.get('payment_id'); if (pid) cleanUrl(); // the return link carries an email
    setLoaded(true); event('visit', l); checkPay(pid, back, ok ? a : null);
  })().catch(() => setLoaded(true)); }, []); // a broken saved value must never leave a blank screen
  useEffect(() => { setPage(lang, T.title); }, [lang]);
  useEffect(() => onBack(() => { if (scr === 'home') return false; stopPlay(); setScr('home'); return true; }), [scr]);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [scr, i]);
  async function checkPay(pid = '', back = false, cur: Access | null = acc) {
    const session = await get('session', ''); if (!pid && !cur && !session) return;
    try {
      const r = await pay({ op: 'check', ...(pid ? { payment: pid } : cur ? { token: cur.token } : { session }) });
      if (r.status === 'paid') { const a = { token: r.token, end: r.end, payment: r.payment }; setAcc(a); put('acc', a); put('session', ''); if (!cur) { setNote('thanks'); setScr('all'); } else setNote(''); }
      else if (r.status === 'processing') { setNote('wait'); setScr('price'); }
      else if (r.status === 'failed') { put('session', ''); if (back) { setNote('fail'); setScr('price'); } }
      else if (cur && !pid) { setAcc(null); put('acc', null); } // refunded
    } catch { /* offline: keep what we have */ }
  }
  const setLang = (l: Lang) => { setLangS(l); put('lang', l); };
  const begin = (list: string[], ok = agreed) => { setIds(list); if (!ok) { setScr('consent'); return; } setI(0); setRes([]); setScr('stop'); playAsk(list[0]); };
  const dq = dailyId(seen);
  const finish = (r: Result[]) => {
    const nb = { ...best, ...Object.fromEntries(r.map(x => [x.id, x.verdict])) }; setBest(nb); put('best', nb);
    const all = [...new Set([...seen, ...r.map(x => x.id)])]; setSeen(all); put('seen', all); setDaily(today()); put('daily', today());
    if (r.length > 1 && !done) { setDone(true); put('done', true); event('stop_done', lang); } setScr('result');
  };
  if (!(fontOk || fontErr) || !loaded) return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  const legal = <Text style={[s.legal, { color: t.dim }]}>{T.legal}</Text>;
  return <View style={{ flex: 1, backgroundColor: t.bg }}><StatusBar style="auto" />
    <ScrollView ref={scroll} contentContainerStyle={[s.page, { paddingHorizontal: width < 360 ? 16 : 20 }, NATIVE && { paddingTop: inset.top + 4, paddingBottom: inset.bottom + 24 }]} keyboardShouldPersistTaps="handled">
      <View style={s.top}>
        <Pressable accessibilityRole="button" onPress={() => { stopPlay(); setScr('home'); }} style={s.logoBtn}><Text style={[s.logo, { color: t.ink }]}>10-4 English</Text></Pressable>
        {scr === 'stop' && <Text style={[s.count, { color: t.dim }]}>{i + 1} / {ids.length}</Text>}
      </View>
      {scr === 'home' && <Rise k={'h' + lang}>
        <View style={s.langs}>{LANGS.map(([l, n]) => <Pressable key={l} accessibilityRole="button" accessibilityState={{ selected: l === lang }} onPress={() => setLang(l)} style={[s.lang, { borderColor: l === lang ? t.ink : t.line, backgroundColor: l === lang ? t.ink : 'transparent' }]}><Text style={{ color: l === lang ? t.bg : t.ink, fontSize: 16, fontWeight: '600' }}>{n}</Text></Pressable>)}</View>
        <Text accessibilityRole="header" style={[s.h1, { color: t.ink }]}>{acc ? T.price : done ? T.daily : T.h1}</Text>
        <Text style={[s.lead, { color: t.dim }]}>{acc ? T.ready(ALL.filter(x => best[x] === 'clear').length, ALL.length) : done ? (daily === today() ? T.dailyDone : T.dailySub) : T.sub}</Text>
        {acc && <Btn t={t} label={T.newStop} onPress={() => begin(pickStop(best))} />}
        {acc && <Btn t={t} kind="line" label={T.all} onPress={() => setScr('all')} />}
        {!acc && (!done || daily !== today()) && <Btn t={t} label={T.start} onPress={() => begin(done ? [dq] : CORE)} />}
        {done && !acc && !NATIVE && <Btn t={t} kind={daily === today() ? 'main' : 'line'} label={T.full} onPress={() => setScr('price')} />}
        {done && !acc && <Btn t={t} kind={NATIVE && daily === today() ? 'main' : 'line'} label={T.reviewAgain} onPress={() => begin(CORE)} />}
        <Text style={[s.parked, { color: t.ink }]}>{T.parked}</Text>
        <Text style={[s.small, { color: t.dim }]}>{T.consent}</Text>
        <Btn t={t} kind="text" label={T.privacy} onPress={() => setScr('privacy')} />
        {NATIVE ? <Btn t={t} kind="line" label={T.all} onPress={() => setScr('list')} /> : <Btn t={t} kind="text" label={T.site} onPress={() => openList(lang)} />}
        {(done || acc) && <TripForm t={t} T={T} trip={trip} save={x => { setTrip(x); put('trip', x); }} />}
      </Rise>}
      {scr === 'stop' && <Ask key={ids[i] + i} token={acc?.token} t={t} lang={lang} id={ids[i]} trip={trip} last={i === ids.length - 1} next={(v) => {
        const r = [...res, { id: ids[i], verdict: v }]; setRes(r); stopPlay();
        if (i < ids.length - 1) { setI(i + 1); playAsk(ids[i + 1]); } else finish(r);
      }} />}
      {scr === 'result' && <Rise k="r">
        <Text accessibilityRole="header" style={[s.h1, { color: t.ink }]}>{T.score(res.filter(r => r.verdict === 'clear').length, res.length)}</Text>
        <Text style={[s.lead, { color: t.dim }]}>{res.every(r => r.verdict === 'clear') ? T.allGood : T.weak}</Text>
        <View style={[s.card, { backgroundColor: t.card, gap: 0, paddingVertical: 4 }]}>{res.map((r, k) => { const q = task(r.id); return <View key={k} style={[s.row, k > 0 && { borderTopWidth: 1, borderColor: t.line }]}>
          <Text style={{ flex: 1, color: t.ink, fontSize: 17, lineHeight: 23 }}>{lang === 'en' ? (q.sign ? q.sign.words : q.en) : q.sign ? q.sign.words : (q as any)[lang]}</Text><Text style={{ fontSize: 15, fontWeight: '700', width: 104, textAlign: 'right', color: tone(t, r.verdict) }}>{T.chip[r.verdict]}</Text></View>; })}</View>
        {res.some(r => r.verdict !== 'clear') && <Btn t={t} kind={acc ? 'main' : 'line'} label={T.repeatWeak} onPress={() => begin(res.filter(r => r.verdict !== 'clear').map(r => r.id))} />}
        {acc ? <Btn t={t} kind="line" label={T.toList} onPress={() => setScr('all')} /> : NATIVE ? <Btn t={t} label={T.all} onPress={() => setScr('list')} /> : <View style={[s.card, { backgroundColor: t.card }]}><Text style={[s.lead, { color: t.ink }]}>{T.fullSub}</Text><Btn t={t} label={T.full} onPress={() => setScr('price')} /></View>}
        <TripForm t={t} T={T} trip={trip} save={x => { setTrip(x); put('trip', x); }} />
      </Rise>}
      {scr === 'price' && <Price t={t} T={T} lang={lang} note={note} recheck={() => checkPay()} back={() => { setNote(''); setScr('home'); }} />}
      {scr === 'all' && acc && <Rise k="a">
        <Text accessibilityRole="header" style={[s.h2, { color: t.ink }]}>{note === 'thanks' ? T.thanks : T.all}</Text>
        <Text style={[s.lead, { color: t.dim }]}>{T.ready(ALL.filter(x => best[x] === 'clear').length, ALL.length)}. {T.until} {new Date(acc.end).toLocaleDateString(lang === 'en' ? 'en-US' : lang === 'es' ? 'es-US' : lang, { day: 'numeric', month: 'long' })}.</Text>
        <Btn t={t} label={T.newStop} onPress={() => { setNote(''); begin(pickStop(best)); }} />
        {note === 'thanks' && <AccessLink t={t} T={T} id={acc.payment} />}
        <View style={[s.card, { backgroundColor: t.card, gap: 0, paddingVertical: 4 }]}>{ALL.map((id, k) => { const q = task(id), b = best[id]; return <Pressable key={id} accessibilityRole="button" onPress={() => begin([id])} style={({ pressed }) => [s.row, k > 0 && { borderTopWidth: 1, borderColor: t.line }, { opacity: pressed ? 0.6 : 1 }]}>
          <Text style={{ flex: 1, color: t.ink, fontSize: 17, lineHeight: 23 }}>{q.sign ? q.sign.words : lang === 'en' ? q.en : (q as any)[lang]}</Text><Text style={{ fontSize: 15, fontWeight: '700', width: 104, textAlign: 'right', color: b ? tone(t, b) : t.dim }}>{b ? T.chip[b] : T.fresh}</Text></Pressable>; })}</View>
        {note !== 'thanks' && <AccessLink t={t} T={T} id={acc.payment} />}
      </Rise>}
      {scr === 'list' && <Rise k="l"><Text accessibilityRole="header" style={[s.h2, { color: t.ink }]}>{T.all}</Text>
        {ALL.map(id => { const q = task(id); return <View key={id} style={[s.card, { backgroundColor: t.card }]}>
          {q.sign ? ('board' in q.sign && q.sign.board ? <Board lines={q.sign.board} /> : <Image source={SIGN[q.sign.id]} style={[s.sign, { height: 150 }]} resizeMode="contain" accessibilityLabel={q.sign.words} />) : <Text style={[s.quote, { color: t.ink }]}>{q.en}</Text>}
          {lang !== 'en' && <Text style={[s.lead, { color: t.dim }]}>{(q.sign || q as any)[lang]}</Text>}
          <Text style={[s.small, { color: t.dim }]}>{T.say}</Text><Text style={[s.lead, { color: t.ink, fontWeight: '600' }]}>{q.sign ? q.sign.say : (q as any).say}</Text>
          <View style={s.two}>{!q.sign && <View style={s.half}><Btn t={t} kind="line" label={T.officer} onPress={() => play(VOICE[id])} /></View>}<View style={s.half}><Btn t={t} kind="line" label={T.play} onPress={() => speak(q.sign ? q.sign.say : (q as any).say)} /></View></View></View>; })}
        <Btn t={t} kind="line" label={T.back} onPress={() => { stopPlay(); setScr('home'); }} /></Rise>}
      {scr === 'consent' && <Rise k="c"><Text accessibilityRole="header" style={[s.h2, { color: t.ink }]}>{T.askVoice}</Text>{T.privacyText.slice(0, 3).map(x => <Text key={x} style={[s.lead, { color: t.ink }]}>{x}</Text>)}
        <Btn t={t} label={T.agree} onPress={() => { setAgreed(true); put('agreed', true); begin(ids, true); }} /><Btn t={t} kind="line" label={T.back} onPress={() => setScr('home')} /><Btn t={t} kind="text" label={T.privacy} onPress={() => setScr('privacy')} /></Rise>}
      {scr === 'privacy' && <Rise k="p"><Text accessibilityRole="header" style={[s.h2, { color: t.ink }]}>{T.privacy}</Text>{T.privacyText.map(x => <Text key={x} style={[s.lead, { color: t.ink }]}>{x}</Text>)}<Btn t={t} kind="line" label={T.back} onPress={() => setScr('home')} /></Rise>}
      {legal}
    </ScrollView></View>;
}
const tone = (t: Theme, v: Verdict) => v === 'clear' ? t.ok : v === 'partial' ? t.mid : t.bad;
const task = (id: string) => { const sign = C.signs.find(x => 'sign_' + x.id === id); return sign ? { ...C.signQ, sign } : { ...C.questions.find(q => q.id === id)!, sign: undefined }; };
const voiceKey = (id: string) => id.startsWith('sign_') ? 'sign' : id;
let onAsk: ((b: boolean) => void) | null = null, asking = false;
const setAsk = (b: boolean) => { asking = b; onAsk?.(b); };
function playAsk(id: string, again = false) { setAsk(true); play(VOICE[voiceKey(id) + (again ? '_again' : '')], () => setAsk(false)); }

function Ask({ t, lang, id, trip, last, next, token }: { token?: string; t: Theme; lang: Lang; id: string; trip: Trip; last: boolean; next: (v: Verdict) => void }) {
  const T = STR[lang], q = useMemo(() => task(id), [id]);
  const [st, setSt] = useState<'idle' | 'rec' | 'wait' | 'done'>('idle'), [level, setLevel] = useState(0), [left, setLeft] = useState(30);
  const [talk, setTalk] = useState(asking), [words, setWords] = useState(false), [again, setAgain] = useState(false), [err, setErr] = useState(''), [r, setR] = useState<Reply | null>(null), [wr, setWr] = useState(0);
  const rec = useRef<Rec | null>(null), busy = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; onAsk = setTalk; return () => { alive.current = false; onAsk = null; rec.current?.cancel(); rec.current = null; }; }, []);
  useEffect(() => { if (st !== 'rec') return; setLeft(30); const k = setInterval(() => setLeft(x => x - 1), 1000); return () => clearInterval(k); }, [st]);
  useEffect(() => { if (st === 'rec' && left <= 0) finish(); }, [left]);
  async function start() {
    if (busy.current) return; busy.current = true; stopPlay(); setAsk(false); setErr('');
    try { const x = await record(setLevel); if (!alive.current) { x.cancel(); return; } rec.current = x; setSt('rec'); event('mic_ok', lang); }
    catch { setErr('mic'); event('mic_no', lang); } finally { busy.current = false; }
  }
  async function finish() {
    const x = rec.current; if (!x) return; rec.current = null; setSt('wait');
    try {
      const { b64, sec } = await x.stop(); if (sec < 0.7) { setErr(T.short); setSt('idle'); return; }
      const a = await send({ audio: b64, id, lang, profile: trip, token }); if (!alive.current) return; event('first_answer', lang);
      if (a.verdict === 'unclear') { setErr(T.unclear); setSt('idle'); return; } setR(a); setSt('done');
    } catch (e: any) { if (alive.current) { setErr(e?.message === 'limit' ? T.limit : T.offline); setSt('idle'); } }
  }
  const redo = () => { setR(null); setWr(0); setSt('idle'); setErr(''); };
  return <Rise k={id + st}>
    {q.sign && ('board' in q.sign && q.sign.board ? <Board lines={q.sign.board} /> : <Image source={SIGN[q.sign.id]} style={s.sign} resizeMode="contain" accessibilityLabel={T.signTitle} />)}
    {st !== 'done' && <>
      <View style={[s.card, { backgroundColor: t.card }]}>
        <Text style={[s.tag, { color: t.dim }]}>{T.officer}</Text><Bars color={t.ink} on={talk} />
        {words && <><Text style={[s.quote, { color: t.ink }]}>{again ? q.again : q.en}</Text>{lang !== 'en' && <Text style={[s.lead, { color: t.dim }]}>{(q as any)[lang]}</Text>}</>}
        <View style={s.two}><View style={s.half}><Btn t={t} kind="line" label={T.again} disabled={st !== 'idle'} onPress={() => { setAgain(true); playAsk(id, true); }} /></View>{!words && <View style={s.half}><Btn t={t} kind="line" label={T.words} onPress={() => setWords(true)} /></View>}</View>
      </View>
      {!!err && <View style={[s.card, { backgroundColor: t.card }]} accessibilityLiveRegion="polite"><Text style={[s.lead, { color: t.bad, fontWeight: '600' }]}>{err === 'mic' ? T.micNo : err}</Text>{err === 'mic' && <Text style={[s.lead, { color: t.ink }]}>{NATIVE ? T.micHelpApp : T.micHelp}</Text>}{err === 'mic' && NATIVE && <Btn t={t} kind="line" label={T.micOpen} onPress={micSettings} />}</View>}
      {st === 'idle' && <Btn t={t} label={T.speak} onPress={start} />}
      {st === 'rec' && <View style={{ gap: 12 }}><Text style={[s.live, { color: t.ink }]}>{T.listening} · {left}</Text><Bars color={t.bad} level={level} on /><Btn t={t} label={T.stop} onPress={finish} /></View>}
      {st === 'wait' && <View style={{ gap: 12 }} accessibilityLiveRegion="polite"><Text style={[s.live, { color: t.ink }]}>{T.checking}</Text><Bars color={t.go} on /></View>}
    </>}
    {st === 'done' && r && <>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[s.h2, { color: tone(t, r.verdict as Verdict) }]}>{T[r.verdict as Verdict]}</Text>
      {!!r.tip && <Text style={[s.lead, { color: t.ink }]}>{r.tip}</Text>}
      <View style={[s.card, { backgroundColor: t.card }]}><Text style={[s.tag, { color: t.dim }]}>{T.say}</Text><Text style={[s.quote, { color: t.ink }]}>{r.say}</Text>{r.say.includes('[') && <Text style={[s.small, { color: t.dim }]}>{T.blanks}</Text>}<Btn t={t} kind="line" label={T.play} onPress={() => speak(r.say)} /></View>
      <View style={{ gap: 2 }}><Text style={[s.small, { color: t.dim }]}>{T.heard}: “{r.heard}”</Text><Btn t={t} kind="text" label={T.misheard} onPress={() => { event('misheard', lang); redo(); }} />
        {wr === 0 && <Btn t={t} kind="text" label={T.wrong} onPress={() => setWr(1)} />}</View>
      {wr === 1 && <View style={[s.card, { backgroundColor: t.card }]}><Text style={[s.lead, { color: t.ink }]}>{T.wrongAsk}</Text><Btn t={t} kind="line" label={T.wrongSend} onPress={() => { event('wrong', lang, { id, verdict: r.verdict, heard: r.heard }); setWr(2); }} /><Btn t={t} kind="text" label={T.wrongNo} onPress={() => setWr(0)} /></View>}
      {wr === 2 && <Text accessibilityLiveRegion="polite" style={[s.lead, { color: t.ink, fontWeight: '600' }]}>{T.wrongOk}</Text>}
      <Btn t={t} label={last ? T.finish : T.next} onPress={() => next(r.verdict as Verdict)} /><Btn t={t} kind="line" label={T.retry} onPress={redo} />
    </>}
  </Rise>;
}
function Price({ t, T, lang, note, recheck, back }: { t: Theme; T: typeof STR.ru; lang: Lang; note: string; recheck: () => void; back: () => void }) {
  const [plan, setPlan] = useState<'d90' | 'd30'>('d90'), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [want, setWant] = useState(false);
  useEffect(() => { event('price_seen', lang); }, []);
  async function go() {
    setBusy(true); setErr(''); event('pay_click', lang);
    try { const r = await pay({ op: 'start', plan, lang }); await put('session', r.session); open(r.url); } catch (e: any) { setErr(e?.message === 'off' ? T.payOff : T.offline); setBusy(false); }
  }
  const msg = note === 'fail' ? T.payFail : note === 'wait' ? T.payWait : '';
  return <Rise k="price"><Text accessibilityRole="header" style={[s.h1, { color: t.ink }]}>{T.price}</Text>
    {!!msg && <View accessibilityLiveRegion="polite" style={[s.card, { backgroundColor: t.card }]}><Text style={[s.lead, { color: t.ink, fontWeight: '600' }]}>{msg}</Text></View>}
    <View style={{ gap: 10 }}>{T.points.map(x => <Text key={x} style={[s.lead, { color: t.ink, paddingLeft: 14, borderLeftWidth: 4, borderColor: t.go }]}>{x}</Text>)}</View>
    <View accessibilityRole="radiogroup" style={{ gap: 10 }}>{([['d90', 39, T.d90, T.save90], ['d30', 19, T.d30, '']] as const).map(([id, usd, name, sub]) => <Pressable key={id} accessibilityRole="radio" accessibilityState={{ checked: plan === id }} onPress={() => setPlan(id)} style={[s.plan, { backgroundColor: t.card, borderColor: plan === id ? t.go : t.line }]}>
      <View style={[s.dot, { borderColor: plan === id ? t.ink : t.dim, backgroundColor: plan === id ? t.ink : 'transparent' }]} /><View style={{ flex: 1 }}><Text style={{ color: t.ink, fontSize: 19, fontWeight: '700' }}>{name}</Text>{!!sub && <Text style={[s.small, { color: t.dim }]}>{sub}</Text>}</View><Text style={[s.h2, { color: t.ink }]}>${usd}</Text></Pressable>)}</View>
    <Text style={[s.parked, { color: t.ink }]}>{T.once}</Text>
    {!PAY_ON && <View style={[s.card, { backgroundColor: t.card }]}><Text style={[s.h3, { color: t.ink }]}>{T.soonT}</Text><Text style={[s.lead, { color: t.ink }]}>{T.soon}</Text>{want ? <Text accessibilityLiveRegion="polite" style={[s.lead, { color: t.ok, fontWeight: '700' }]}>{T.wantOk}</Text> : <Btn t={t} label={T.want} onPress={() => { event('want', lang, { id: plan }); setWant(true); }} />}</View>}
    {!!err && <View accessibilityLiveRegion="polite" style={[s.card, { backgroundColor: t.card }]}><Text style={[s.lead, { color: t.ink, fontWeight: '600' }]}>{err}</Text></View>}
    {PAY_ON && (note === 'wait' ? <Btn t={t} label={T.recheck} onPress={recheck} /> : <Btn t={t} label={busy ? T.opening : `${T.buy} $${plan === 'd90' ? 39 : 19}`} disabled={busy} onPress={go} />)}
    {PAY_ON && <><Text style={[s.small, { color: t.dim }]}>{T.tax}</Text><Refund t={t} T={T} /></>}<Btn t={t} kind="text" label={T.back} onPress={back} /></Rise>;
}
const MAIL = 's@tepexa.com';
function Refund({ t, T }: { t: Theme; T: typeof STR.ru }) {
  return <View><Text style={[s.small, { color: t.dim }]}>{T.refund}</Text><Pressable accessibilityRole="link" onPress={() => open(`mailto:${MAIL}?subject=10-4%20English`)} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}><Text selectable style={[s.small, { color: t.ink, fontWeight: '700', textDecorationLine: 'underline' }]}>{MAIL}</Text></Pressable></View>;
}
function AccessLink({ t, T, id }: { t: Theme; T: typeof STR.ru; id: string }) {
  const [ok, setOk] = useState(false), url = accessUrl(id);
  return <View style={[s.card, { backgroundColor: t.card }]}><Text style={[s.h3, { color: t.ink }]}>{T.link}</Text><Text style={[s.small, { color: t.dim }]}>{T.linkSub}</Text><Text selectable style={[s.small, { color: t.ink }]}>{url}</Text>
    <Btn t={t} kind="line" label={ok ? T.copied : T.copy} onPress={() => navigator.clipboard?.writeText(url).then(() => setOk(true), () => {})} /><Refund t={t} T={T} /></View>;
}
function TripForm({ t, T, trip, save }: { t: Theme; T: typeof STR.ru; trip: Trip; save: (x: Trip) => void }) {
  const [v, setV] = useState(trip), [ok, setOk] = useState(false);
  return <View style={[s.card, { backgroundColor: t.card }]}><Text style={[s.h3, { color: t.ink }]}>{T.trip}</Text><Text style={[s.small, { color: t.dim }]}>{T.tripSub}</Text>
    {([['from', 'Dallas, Texas'], ['to', 'Atlanta, Georgia'], ['cargo', 'frozen chicken'], ['company', 'Blue Line Logistics']] as const).map(([k, ph]) => <View key={k} style={{ gap: 6 }}><Text style={{ color: t.ink, fontSize: 16, fontWeight: '600' }}>{T[k]}</Text><TextInput accessibilityLabel={T[k]} value={v[k]} maxLength={60} placeholder={ph} placeholderTextColor={t.dim} onChangeText={x => { setV({ ...v, [k]: x }); setOk(false); }} style={[s.input, { color: t.ink, borderColor: t.line, backgroundColor: t.bg }]} /></View>)}
    <Btn t={t} kind="line" label={ok ? T.saved : T.save} onPress={() => { save(v); setOk(true); }} /></View>;
}
const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingTop: 12, paddingBottom: 40, gap: 16, flexGrow: 1 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 48 }, logoBtn: { minHeight: 44, justifyContent: 'center' }, logo: { fontFamily: H, fontSize: 24 }, count: { fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  langs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, lang: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderWidth: 2, borderRadius: 10 },
  h1: { fontFamily: H, fontSize: 40, lineHeight: 43 }, h2: { fontFamily: H, fontSize: 32, lineHeight: 35 }, h3: { fontFamily: H, fontSize: 24 }, lead: { fontSize: 18, lineHeight: 26 }, small: { fontSize: 15, lineHeight: 21 }, legal: { fontSize: 14, lineHeight: 20, marginTop: 'auto', paddingTop: 20 },
  parked: { fontSize: 18, fontWeight: '700' }, tag: { fontSize: 15, fontWeight: '600' }, quote: { fontSize: 23, lineHeight: 30, fontWeight: '600' }, live: { fontSize: 18, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'] },
  btn: { minHeight: 64, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' }, btnText: { minHeight: 44, alignSelf: 'flex-start', paddingHorizontal: 0, paddingVertical: 6 }, btnLabel: { fontSize: 19, fontWeight: '700', textAlign: 'center' },
  card: { borderRadius: 16, padding: 18, gap: 12 }, row: { flexDirection: 'row', gap: 12, paddingVertical: 14, alignItems: 'center' }, two: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, half: { flexGrow: 1, flexBasis: 140 },
  bars: { height: 48, flexDirection: 'row', gap: 5, justifyContent: 'center', alignItems: 'center' }, sign: { width: '100%', height: 220 }, board: { backgroundColor: '#0B0B0B', borderRadius: 8, borderWidth: 6, borderColor: '#33383B', paddingVertical: 28, alignItems: 'center', gap: 8 }, boardText: { color: '#FFB000', fontSize: 26, fontWeight: '800', letterSpacing: 3, fontFamily: 'monospace', textAlign: 'center' },
  plan: { minHeight: 76, borderWidth: 3, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14 }, dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 3 },
  input: { minHeight: 52, borderWidth: 2, borderRadius: 10, paddingHorizontal: 14, fontSize: 18 },
});
