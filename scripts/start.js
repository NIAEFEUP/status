import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// adapter-node reads runtime settings from process.env. Load .env here so
// `npm start` works the same way as `npm run dev` (existing env vars win).
const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
	for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith('#')) continue;
		const eq = trimmed.indexOf('=');
		if (eq <= 0) continue;
		const key = trimmed.slice(0, eq).trim();
		if (!/^[A-Z0-9_]+$/i.test(key) || Object.hasOwn(process.env, key)) continue;
		let value = trimmed.slice(eq + 1).trim();
		if (value.length >= 2 && ['"', "'"].includes(value[0]) && value.at(-1) === value[0]) {
			value = value.slice(1, -1);
		}
		process.env[key] = value;
	}
}

const entry = path.resolve(import.meta.dirname, '..', 'build', 'index.js');
if (!fs.existsSync(entry)) {
	console.error('No production build found. Run "npm run build" first, then "npm start".');
	process.exit(1);
}

await import(pathToFileURL(entry).href);
