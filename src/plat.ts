// What differs between the web page and the phone app. plat.native.ts is the phone side.
import type { Lang } from './strings';
// EXPO_PUBLIC_APPVIEW=1 shows the phone app layout in a browser (tests and store screenshots).
export const NATIVE: boolean = process.env.EXPO_PUBLIC_APPVIEW === '1', BASE = '/apps/trucker-english', SRC = NATIVE ? 'app_view' : '';
export const query = () => new URLSearchParams(location.search);
export const cleanUrl = () => history.replaceState(null, '', location.pathname);
export const setPage = (lang: Lang, title: string) => { document.documentElement.lang = lang; document.title = title; };
export const open = (url: string) => location.assign(url);
export const openList = (lang: Lang) => location.assign(BASE + (lang === 'en' ? '' : '/' + lang) + '#q');
export const micSettings = () => {};
export const onBack = (_: () => boolean) => () => {};
export const accessUrl = (id: string) => location.origin + BASE + '/practice?access=' + id;
