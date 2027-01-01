import { ko, type Strings } from './ko';
import { en } from './en';

export type Lang = 'ko' | 'en';

export function getStrings(lang: Lang): Strings {
  return lang === 'en' ? en : ko;
}
