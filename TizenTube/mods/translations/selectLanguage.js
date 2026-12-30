/**
 * Which of the bundled languages one TV needs: its own, the wider language it
 * belongs to ("es" for "es-419"), and English for lines nobody translated yet.
 */
export function languagesFor(language, available) {
  const wanted = String(language || '').replace(/_/g, '-').toLowerCase();
  return available.filter(code => {
    const known = code.toLowerCase();
    return known === 'en' || wanted === known || wanted.startsWith(`${known}-`);
  });
}

/** The build ships each language as JSON text (rollup.config.js); only `codes` are read. */
export function readResources(resources, codes) {
  const read = {};
  for (const code of codes) {
    const { translation } = resources[code];
    read[code] = { translation: typeof translation === 'string' ? JSON.parse(translation) : translation };
  }
  return read;
}
