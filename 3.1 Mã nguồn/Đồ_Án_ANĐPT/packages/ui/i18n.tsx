'use client';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
import translations from './translations.json';
const LocaleContext = createContext({ language: 'vi', setLanguage: (_value: string) => {} });
export const useLanguage = () => useContext(LocaleContext).language;
export function setAppLanguage(value: string) {
  localStorage.setItem('cn-language', value);
  window.dispatchEvent(new CustomEvent('cn-language', { detail: value }));
}
export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguage] = useState('vi');
  useEffect(() => {
    setLanguage(localStorage.getItem('cn-language') === 'en' ? 'en' : 'vi');
    const listener = (e: Event) => setLanguage((e as CustomEvent).detail === 'en' ? 'en' : 'vi');
    window.addEventListener('cn-language', listener);
    return () => window.removeEventListener('cn-language', listener);
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return (
    <LocaleContext.Provider value={{ language, setLanguage: setAppLanguage }}>
      {children}
    </LocaleContext.Provider>
  );
}
export function LanguageToggle() {
  const { language, setLanguage } = useContext(LocaleContext);
  return (
    <button
      className="icon-button language"
      aria-label={language === 'vi' ? 'Switch to English' : 'Chuyển sang tiếng Việt'}
      onClick={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
    >
      <Globe size={17} />
      <span>{language.toUpperCase()}</span>
    </button>
  );
}
function translate(value: string, language: string) {
  if (language !== 'en') return value;
  const normalized = value.trim().replace(/\s+/g, ' ');
  const result = (translations as Record<string, string>)[normalized];
  if (result) return value.replace(value.trim(), result);
  return value
    .replace(/^Duyệt (\d+) yêu cầu trong (\d+) ngày\?$/, 'Approve $1 requests for $2 days?')
    .replace(/^Có quyền đến /, 'Access until ')
    .replace(/^Mùa /, 'Season ')
    .replace(/^Tập /, 'Episode ')
    .replace(/^Quản lý tập · /, 'Manage episodes · ')
    .replace(/^Kiểm tra DRM · /, 'DRM preview · ');
}
function localize(node: React.ReactNode, language: string): React.ReactNode {
  if (typeof node === 'string') return translate(node, language);
  if (Array.isArray(node))
    return node.map((child, index) => (
      <React.Fragment key={React.isValidElement(child) ? (child.key ?? index) : index}>
        {localize(child, language)}
      </React.Fragment>
    ));
  if (!React.isValidElement(node)) return node;
  const props = node.props as Record<string, any>;
  const next: Record<string, any> = {};
  for (const key of ['title', 'label', 'placeholder', 'aria-label', 'alt', 'text', 'detail'])
    if (typeof props[key] === 'string') next[key] = translate(props[key], language);
  if (props.children !== undefined) next.children = localize(props.children, language);
  return React.cloneElement(node, next);
}
// Localize presentation text only. Event handlers, API values, IDs and user data remain untouched.
export function Localized({ children }: { children: React.ReactNode }) {
  const { language } = useContext(LocaleContext);
  return <>{localize(children, language)}</>;
}
