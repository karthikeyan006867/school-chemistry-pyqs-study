import { jsPDF } from 'jspdf';
import type { ChapterBucket } from './grouping';

function sanitizeForPdfFont(input: string): string {
  if (!input) return '';
  const charMap: Record<string, string> = {
    '₀': '0',
    '₁': '1',
    '₂': '2',
    '₃': '3',
    '₄': '4',
    '₅': '5',
    '₆': '6',
    '₇': '7',
    '₈': '8',
    '₉': '9',
    '⁰': '^0',
    '¹': '^1',
    '²': '^2',
    '³': '^3',
    '⁴': '^4',
    '⁵': '^5',
    '⁶': '^6',
    '⁷': '^7',
    '⁸': '^8',
    '⁹': '^9',
    '⁺': '^+',
    '⁻': '^-',
    '₊': '+',
    '₋': '-',
    '→': '->',
    '←': '<-',
    '⇌': '<=>',
    '⇄': '<=>',
    '↑': '(g)',
    '↓': '(s)',
    'Δ': 'Delta ',
    'λ': 'lambda',
    'Λ': 'Lambda',
    'κ': 'kappa',
    'α': 'alpha',
    'β': 'beta',
    'γ': 'gamma',
    'η': 'eta',
    'ρ': 'rho',
    'π': 'pi',
    'θ': 'theta',
    'Ω': 'ohm',
    'µ': 'u',
    '−': '-',
    '–': '-',
    '—': '--',
    '≥': '>=',
    '≤': '<=',
    '≠': '!=',
    '≈': '~',
    '∞': 'infinity',
    '“': '"',
    '”': '"',
    '‘': "'",
    '’': "'",
    '•': '-',
    '·': ' | ',
    '°': ' deg ',
    '×': 'x',
    '÷': '/',
  };

  return input.replace(/[^\x09\x0A\x0D\x20-\x7E]/g, (ch) => charMap[ch] ?? ' ');
}

export interface PdfCompileOptions {
  chapters: ChapterBucket[];
  title?: string;
  subtitle?: string;
}

export function compileChemistryPdf({
  chapters,
  title = 'Class 12 Chemistry — Chapter & Topic Question Bank',
  subtitle,
}: PdfCompileOptions): void {
  if (chapters.length === 0) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 48;
  const marginTop = 52;
  const marginBottom = 52;
  const contentWidth = pageWidth - marginX * 2;

  let y = marginTop;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - marginBottom) {
      doc.addPage();
      y = marginTop;
    }
  };

  const totalQuestions = chapters.reduce((acc, c) => acc + c.totalQuestions, 0);
  const totalTopics = chapters.reduce((acc, c) => acc + c.topics.length, 0);

  // Page 1: Title & Chapter Index
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(sanitizeForPdfFont(title), contentWidth);
  doc.text(titleLines, marginX, y);
  y += titleLines.length * 25 + 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(71, 85, 105);
  const summaryText =
    subtitle ||
    `${chapters.length} Chapters | ${totalTopics} Topics | ${totalQuestions} Questions Extracted`;
  doc.text(sanitizeForPdfFont(summaryText), marginX, y);
  y += 18;

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.75);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 24;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Contents by Chapter (Each Lesson Starts on a New Page)', marginX, y);
  y += 18;

  chapters.forEach((chapter, idx) => {
    ensureSpace(20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    const leftText = sanitizeForPdfFont(`${idx + 1}. ${chapter.chapter}`);
    doc.text(leftText, marginX, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    const rightText = `${chapter.topics.length} topics | ${chapter.totalQuestions} Qs`;
    doc.text(rightText, pageWidth - marginX, y, { align: 'right' });
    y += 18;
  });

  // Render each Chapter starting cleanly on a new page
  chapters.forEach((chapter, chapterIdx) => {
    doc.addPage();
    y = marginTop;

    // Chapter Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(2, 132, 199);
    doc.text(
      sanitizeForPdfFont(`${chapter.branch.toUpperCase()}  |  LESSON ${chapterIdx + 1}`),
      marginX,
      y,
    );
    y += 16;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    const chLines = doc.splitTextToSize(sanitizeForPdfFont(chapter.chapter), contentWidth);
    doc.text(chLines, marginX, y);
    y += chLines.length * 22;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${chapter.topics.length} Topics | ${chapter.totalQuestions} Questions`,
      marginX,
      y,
    );
    y += 12;

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(1);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 22;

    // Topics under this Chapter
    chapter.topics.forEach((topicBucket, topicIdx) => {
      // Ensure topic header + first question header don't orphan
      ensureSpace(64);

      if (topicIdx > 0) {
        y += 8;
      }

      doc.setFillColor(241, 245, 249);
      const topicTitle = sanitizeForPdfFont(
        `Topic ${topicIdx + 1}: ${topicBucket.topic} (${topicBucket.questions.length})`,
      );
      const topicLines = doc.splitTextToSize(topicTitle, contentWidth - 16);
      const boxHeight = topicLines.length * 14 + 12;
      doc.rect(marginX, y - 12, contentWidth, boxHeight, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(topicLines, marginX + 8, y + 2);
      y += boxHeight + 10;

      // Questions under this Topic
      topicBucket.questions.forEach((q, qIdx) => {
        const metaLine = sanitizeForPdfFont(
          `Q${qIdx + 1}.  [${q.year} ${q.examType} | Set ${q.setCode} | Paper Q${q.questionNumber} | ${q.marks} Mark${q.marks === 1 ? '' : 's'} | ${q.questionType}]`,
        );
        const bodyLines = doc.splitTextToSize(
          sanitizeForPdfFont(q.fullText),
          contentWidth - 8,
        );

        const estimatedMinHeight = 16 + Math.min(bodyLines.length, 4) * 13 + 12;
        ensureSpace(estimatedMinHeight);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(2, 132, 199);
        doc.text(metaLine, marginX, y);
        y += 14;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        for (const line of bodyLines) {
          ensureSpace(14);
          doc.text(line, marginX + 4, y);
          y += 13.5;
        }

        if (q.options && q.options.length > 0) {
          y += 3;
          for (const opt of q.options) {
            const optLines = doc.splitTextToSize(
              sanitizeForPdfFont(opt),
              contentWidth - 20,
            );
            for (const ol of optLines) {
              ensureSpace(13);
              doc.text(ol, marginX + 16, y);
              y += 13;
            }
          }
        }

        if (q.subParts && q.subParts.length > 0) {
          y += 3;
          for (const part of q.subParts) {
            const partText = `${part.label} ${part.text}${
              part.marks ? ` (${part.marks}M)` : ''
            }`;
            const partLines = doc.splitTextToSize(
              sanitizeForPdfFont(partText),
              contentWidth - 20,
            );
            for (const pl of partLines) {
              ensureSpace(13);
              doc.text(pl, marginX + 16, y);
              y += 13;
            }
          }
        }

        if (q.hasOrChoice && q.orAlternativeText) {
          y += 4;
          ensureSpace(26);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          doc.setTextColor(71, 85, 105);
          doc.text('OR', marginX + 16, y);
          y += 13;

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9.5);
          doc.setTextColor(30, 41, 59);
          const orLines = doc.splitTextToSize(
            sanitizeForPdfFont(q.orAlternativeText),
            contentWidth - 20,
          );
          for (const ol of orLines) {
            ensureSpace(13);
            doc.text(ol, marginX + 16, y);
            y += 13;
          }
        }

        if (q.diagramNote) {
          ensureSpace(14);
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(8.5);
          doc.setTextColor(100, 116, 139);
          const diagLines = doc.splitTextToSize(
            sanitizeForPdfFont(`[Figure note: ${q.diagramNote}]`),
            contentWidth - 16,
          );
          for (const dl of diagLines) {
            ensureSpace(12);
            doc.text(dl, marginX + 12, y);
            y += 12;
          }
        }

        y += 10;
        if (qIdx < topicBucket.questions.length - 1) {
          ensureSpace(10);
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.5);
          doc.line(marginX, y - 4, pageWidth - marginX, y - 4);
          y += 6;
        }
      });
    });
  });

  // Add page numbers to every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `ChemBank 12 | Class 12 Chemistry Question Bank`,
      marginX,
      pageHeight - 24,
    );
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - marginX, pageHeight - 24, {
      align: 'right',
    });
  }

  const filename =
    chapters.length === 1
      ? `Chemistry_${chapters[0].chapter.replace(/[^a-zA-Z0-9]+/g, '_')}_Questions.pdf`
      : 'Class12_Chemistry_Chapter_Topic_Question_Bank.pdf';

  doc.save(filename);
}
