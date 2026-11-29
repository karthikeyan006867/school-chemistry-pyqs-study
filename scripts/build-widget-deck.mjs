import fs from 'fs';
import path from 'path';

const root = process.cwd();
const bankPath = path.join(root, 'public', 'offline-chemistry-bank.json');
const outDir = path.join(root, 'android', 'app', 'src', 'main', 'assets');
const outPath = path.join(outDir, 'widget-flashcards.json');

const PHYSICAL = new Set([
  'Solutions',
  'Electrochemistry',
  'Chemical Kinetics',
  'The Solid State',
  'Surface Chemistry',
]);

const INORGANIC = new Set([
  'The d- and f-Block Elements',
  'Coordination Compounds',
  'General Principles and Processes of Isolation of Elements',
  'The p-Block Elements',
]);

function branchCode(chapter) {
  if (PHYSICAL.has(chapter)) return 'P';
  if (INORGANIC.has(chapter)) return 'I';
  return 'O';
}

function cleanText(str, maxLen) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  return s.slice(0, maxLen - 1).trimEnd() + '…';
}

if (!fs.existsSync(bankPath)) {
  console.error('Missing public/offline-chemistry-bank.json');
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(bankPath, 'utf8'));
const questions = Array.isArray(raw.questions) ? raw.questions : [];
const answers = raw.answers && typeof raw.answers === 'object' ? raw.answers : {};

const cards = questions.map((q) => {
  const ans = answers[q.id];
  const ansParts = [];
  if (ans?.correctOption) ansParts.push(ans.correctOption);
  if (ans?.shortAnswer) ansParts.push(ans.shortAnswer);
  const fullAnswer = cleanText(ansParts.join(' — '), 240);
  const formula = ans?.keyFormulaOrEquation ? cleanText(ans.keyFormulaOrEquation, 110) : '';

  let prompt = q.fullText || '';
  if (Array.isArray(q.subParts) && q.subParts.length > 0) {
    const firstPart = q.subParts[0];
    if (prompt.length < 90) {
      prompt += ` ${firstPart.label || ''} ${firstPart.text || ''}`;
    }
  }

  return {
    id: q.id,
    b: branchCode(q.chapter),
    c: q.chapter,
    t: cleanText(q.topic, 48),
    y: q.year,
    m: q.marks,
    qt: q.questionType,
    q: cleanText(prompt, 210),
    a: fullAnswer || 'Open card inside ChemBank 12 for full solution.',
    f: formula,
  };
});

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(cards), 'utf8');
console.log(`Generated ${cards.length} widget flashcards -> ${outPath} (${Math.round(fs.statSync(outPath).size / 1024)} KB)`);
