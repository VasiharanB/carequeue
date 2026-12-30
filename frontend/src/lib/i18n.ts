import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from '../locales/en'
import ta from '../locales/ta'

const saved = localStorage.getItem('carequeue.language')

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ta: { translation: ta } },
  lng: saved ?? 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

export function setLanguage(language: 'en' | 'ta') {
  localStorage.setItem('carequeue.language', language)
  i18n.changeLanguage(language)
}

export default i18n
