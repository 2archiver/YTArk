import i18n from 'i18next';
import resources from './i18nResources.js';
import { languagesFor, readResources } from './selectLanguage.js';

const language = window?.yt?.config_?.HL || navigator.language.replace(/(\-.*)/g, '');

i18n.init({
  lng: language,
  fallbackLng: 'en',
  resources: readResources(resources, languagesFor(language, Object.keys(resources))),
  debug: false,
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
