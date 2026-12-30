// Only the languages a TV needs are read (translations/selectLanguage.js), with
// the same words on screen as when every language was loaded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import i18next from 'i18next';
import { languagesFor, readResources } from '../translations/selectLanguage.js';

const source = readFileSync(new URL('../translations/i18nResources.js', import.meta.url), 'utf8');
const files = Object.fromEntries([...source.matchAll(/^import (\w+) from '\.\/resources\/(.+?\.json)'/gm)].map(match => [match[1], match[2]]));
const text = {};
for (const [, quoted, plain, name] of source.matchAll(/^\s+(?:"([\w-]+)"|(\w+)): \{\s+translation: (\w+)/gm)) {
  text[quoted || plain] = { translation: JSON.stringify(JSON.parse(readFileSync(new URL(`../translations/resources/${files[name]}`, import.meta.url), 'utf8'))) };
}
const codes = Object.keys(text);
const keysOf = (value, prefix = '') => Object.entries(value).flatMap(([key, item]) => (typeof item === 'object' ? keysOf(item, `${prefix}${key}.`) : [`${prefix}${key}`]));

test('every language shows the same words as with all of them loaded', async () => {
  assert.equal(codes.length, 31 + 1);
  const all = readResources(text, codes);
  const keys = keysOf(all.en.translation);
  for (const lng of [...codes, 'en-GB', 'en-AU', 'de-AT', 'es-MX', 'pt', 'fi', 'zh', 'zh-Hans-CN', 'sr-Cyrl-RS', 'fr_CA', 'xx', '', undefined]) {
    const options = { lng, fallbackLng: 'en', interpolation: { escapeValue: false } };
    const before = i18next.createInstance(); await before.init({ ...options, resources: all });
    const after = i18next.createInstance(); await after.init({ ...options, resources: readResources(text, languagesFor(lng, codes)) });
    for (const key of keys) assert.equal(after.t(key), before.t(key), `${lng}: ${key}`);
  }
});

test('one or two languages are read, never all of them', () => {
  assert.deepEqual(languagesFor('en-AU', codes), ['en']);
  assert.deepEqual(languagesFor('es-419', codes).sort(), ['en', 'es', 'es-419']);
  assert.deepEqual(languagesFor('de', codes).sort(), ['de', 'en']);
  assert.deepEqual(languagesFor(undefined, codes), ['en']);
});
