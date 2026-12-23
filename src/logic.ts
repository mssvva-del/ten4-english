import C from './content.json';
// First stop: the five questions Oregon DOT lists as the usual opening ones, plus one sign with words.
export const CORE = ['from_to', 'license', 'cargo', 'company', 'start', 'sign_weigh'];
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export const ALL = [...C.questions.map(q => q.id), ...C.signs.map(x => 'sign_' + x.id)];
export const dailyId = (seen: string[]) => ALL.find(x => !seen.includes(x)) || ALL[new Date().getDate() % ALL.length];
// A new stop: 5 questions and 1 sign, answers that were not clear yet come first.
export function pickStop(best: Record<string, string>, rnd = Math.random) {
  const pick = (ids: string[], n: number) => ids.map(id => [(best[id] === 'clear' ? 1 : 0) + rnd() * 0.9, id] as const).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
  return [...pick(ALL.filter(x => !x.startsWith('sign_')), 5), ...pick(ALL.filter(x => x.startsWith('sign_')), 1)];
}
