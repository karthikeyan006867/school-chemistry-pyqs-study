import type { ExtractedQuestion, QuestionAnswer } from '../types/chemistry';

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = `${current} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }

  return lines;
}

export function renderAnswerSheetImage(
  question: ExtractedQuestion,
  answer: QuestionAnswer,
): string {
  const width = 920;
  const paddingX = 44;
  const contentWidth = width - paddingX * 2;
  const scale = 2;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return '';

  // Measure layout height dynamically
  let totalHeight = 40; // Top margin

  // Header metadata + Title
  totalHeight += 52;

  // Correct Option / Short Answer block
  mctx.font = '600 17px "DM Sans", system-ui, sans-serif';
  const mainAnswerText = answer.correctOption
    ? `Correct Option: ${answer.correctOption}\n${answer.shortAnswer}`
    : answer.shortAnswer;
  const shortLines = wrapLines(mctx, mainAnswerText, contentWidth - 32);
  const shortBlockHeight = shortLines.length * 25 + 28;
  totalHeight += shortBlockHeight + 20;

  // Formula / Equation box
  let formulaLines: string[] = [];
  let formulaBlockHeight = 0;
  if (answer.keyFormulaOrEquation) {
    mctx.font = '600 16px "IBM Plex Mono", monospace';
    formulaLines = wrapLines(mctx, answer.keyFormulaOrEquation, contentWidth - 32);
    formulaBlockHeight = formulaLines.length * 24 + 34;
    totalHeight += formulaBlockHeight + 20;
  }

  // Step-by-step points
  mctx.font = '400 15.5px "DM Sans", system-ui, sans-serif';
  const wrappedSteps = answer.explanationSteps.map((step, i) =>
    wrapLines(mctx, `${i + 1}. ${step}`, contentWidth - 16),
  );
  if (wrappedSteps.length > 0) {
    totalHeight += 28; // "Marking Scheme Points" label
    for (const stepLines of wrappedSteps) {
      totalHeight += stepLines.length * 23 + 10;
    }
  }

  totalHeight += 48; // Footer

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = totalHeight * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.scale(scale, scale);

  // Clean paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, totalHeight);

  // Subtle outer frame
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(1, 1, width - 2, totalHeight - 2);

  let y = 36;

  // Top Header Strip
  ctx.fillStyle = '#0284c7';
  ctx.font = '700 12px "IBM Plex Mono", monospace';
  ctx.fillText(
    `ANSWER SHEET  |  ${question.chapter.toUpperCase()}  |  ${question.topic.toUpperCase()}`,
    paddingX,
    y,
  );
  y += 22;

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    `${question.year} ${question.examType} · Set ${question.setCode} · Paper Q${question.questionNumber} (${question.marks} Mark${question.marks === 1 ? '' : 's'})`,
    paddingX,
    y,
  );
  y += 14;

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(paddingX, y);
  ctx.lineTo(width - paddingX, y);
  ctx.stroke();
  y += 20;

  // Answer Callout Box
  ctx.fillStyle = '#f0f9ff';
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 1;
  ctx.fillRect(paddingX, y, contentWidth, shortBlockHeight);
  ctx.strokeRect(paddingX, y, contentWidth, shortBlockHeight);

  ctx.fillStyle = '#0c4a6e';
  ctx.font = '600 17px "DM Sans", system-ui, sans-serif';
  let sy = y + 26;
  for (const line of shortLines) {
    ctx.fillText(line, paddingX + 16, sy);
    sy += 25;
  }
  y += shortBlockHeight + 20;

  // Key Formula / Reaction Box
  if (answer.keyFormulaOrEquation && formulaLines.length > 0) {
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#e2e8f0';
    ctx.fillRect(paddingX, y, contentWidth, formulaBlockHeight);
    ctx.strokeRect(paddingX, y, contentWidth, formulaBlockHeight);

    ctx.fillStyle = '#475569';
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillText('KEY FORMULA / CHEMICAL EQUATION', paddingX + 16, y + 18);

    ctx.fillStyle = '#0f172a';
    ctx.font = '600 16px "IBM Plex Mono", monospace';
    let fy = y + 40;
    for (const fl of formulaLines) {
      ctx.fillText(fl, paddingX + 16, fy);
      fy += 24;
    }
    y += formulaBlockHeight + 20;
  }

  // Marking Scheme Steps
  if (wrappedSteps.length > 0) {
    ctx.fillStyle = '#334155';
    ctx.font = '700 12px "IBM Plex Mono", monospace';
    ctx.fillText('EXPLANATION & MARKING POINTS', paddingX, y);
    y += 22;

    ctx.fillStyle = '#1e293b';
    ctx.font = '400 15.5px "DM Sans", system-ui, sans-serif';
    for (const stepLines of wrappedSteps) {
      for (const sl of stepLines) {
        ctx.fillText(sl, paddingX + 8, y);
        y += 23;
      }
      y += 8;
    }
  }

  // Footer
  ctx.fillStyle = '#94a3b8';
  ctx.font = '400 11px "IBM Plex Mono", monospace';
  ctx.fillText('ChemBank 12 — Offline Chemistry Answer Reference', paddingX, totalHeight - 16);

  return canvas.toDataURL('image/png');
}
