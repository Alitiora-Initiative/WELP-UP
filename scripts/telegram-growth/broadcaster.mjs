import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const targets = JSON.parse(await readFile(resolve(root, 'scripts/telegram-growth/channels.json'), 'utf8'));
const dryRun = process.argv.includes('--dry-run') || !process.argv.includes('--live');
const message = 'Explore verified Solana pools and wallet-controlled WELP launches at https://welpup.fun';
if (!Array.isArray(targets)) throw new Error('Target registry must be a JSON array.');
for (const target of targets) {
  if (!target || typeof target.chatId !== 'string' || target.optIn !== true) throw new Error('Each target must have a string chatId and explicit optIn=true.');
}
if (dryRun) {
  process.stdout.write(JSON.stringify({ mode: 'dry-run', targetCount: targets.length, targets: targets.map(({ chatId }) => chatId), message }, null, 2) + '\n');
} else {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN is required for --live.');
  for (const { chatId } of targets) {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chatId, text: message, link_preview_options: { is_disabled: false } }) });
    const payload = await response.json();
    if (!response.ok || payload.ok !== true) throw new Error(`Telegram delivery failed (${response.status}) for an opted-in target.`);
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 5000));
  }
  process.stdout.write(`Delivered to ${targets.length} explicitly opted-in destinations.\n`);
}
