import {
  getChapterBranch,
  getChapterIndex,
  type ChemistrySubjectBranch,
  type ExtractedQuestion,
  type ProgressMap,
} from '../types/chemistry';

export interface TopicBucket {
  topic: string;
  questions: ExtractedQuestion[];
  completedCount: number;
}

export interface ChapterBucket {
  chapter: string;
  branch: ChemistrySubjectBranch;
  chapterOrder: number;
  topics: TopicBucket[];
  totalQuestions: number;
  completedCount: number;
}

export function groupQuestionsByChapterAndTopic(
  questions: ExtractedQuestion[],
  progress: ProgressMap = {},
): ChapterBucket[] {
  const chapterMap = new Map<string, Map<string, ExtractedQuestion[]>>();

  for (const q of questions) {
    const ch = q.chapter || 'General Chemistry';
    const tp = q.topic || 'General Concepts';

    if (!chapterMap.has(ch)) {
      chapterMap.set(ch, new Map());
    }
    const topicMap = chapterMap.get(ch)!;
    if (!topicMap.has(tp)) {
      topicMap.set(tp, []);
    }
    topicMap.get(tp)!.push(q);
  }

  const chapters: ChapterBucket[] = [];

  for (const [chapter, topicMap] of chapterMap.entries()) {
    const topics: TopicBucket[] = [];
    let totalQuestions = 0;
    let chapterCompleted = 0;

    for (const [topic, list] of topicMap.entries()) {
      const sorted = [...list].sort((a, b) => {
        if (b.year !== a.year) return b.year - a.year;
        if (a.examType !== b.examType) return a.examType === 'Main' ? -1 : 1;
        if (a.setCode !== b.setCode) return a.setCode.localeCompare(b.setCode);
        const numA = parseInt(a.questionNumber, 10);
        const numB = parseInt(b.questionNumber, 10);
        if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
          return numA - numB;
        }
        return a.questionNumber.localeCompare(b.questionNumber);
      });

      const completedCount = sorted.filter((q) => progress[q.id]?.completed).length;
      totalQuestions += sorted.length;
      chapterCompleted += completedCount;

      topics.push({
        topic,
        questions: sorted,
        completedCount,
      });
    }

    topics.sort((a, b) => {
      if (b.questions.length !== a.questions.length) {
        return b.questions.length - a.questions.length;
      }
      return a.topic.localeCompare(b.topic);
    });

    chapters.push({
      chapter,
      branch: getChapterBranch(chapter),
      chapterOrder: getChapterIndex(chapter),
      topics,
      totalQuestions,
      completedCount: chapterCompleted,
    });
  }

  chapters.sort((a, b) => {
    if (a.chapterOrder !== b.chapterOrder) return a.chapterOrder - b.chapterOrder;
    return a.chapter.localeCompare(b.chapter);
  });

  return chapters;
}
