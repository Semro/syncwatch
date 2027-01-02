import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'csv-parse/sync';

const csv = readFileSync(join(import.meta.dirname, 'locales.csv'), 'utf8');
const [[, , ...locales], ...rows] = parse(csv);

for (const [column, locale] of locales.entries()) {
  if (!/^[\w-]+$/.test(locale)) {
    throw new Error(`Invalid locale code: ${locale}`);
  }

  const messages = Object.create(null);
  for (const [key, field, ...translations] of rows) {
    if (!key || field !== 'message') {
      throw new Error(`Expected a message row for ${key}`);
    }
    const message = translations[column];
    if (message) messages[key] = { message };
  }

  const dir = join(import.meta.dirname, '../syncwatch-extension/public/_locales', locale);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'messages.json'), `${JSON.stringify(messages)}\n`);
}
