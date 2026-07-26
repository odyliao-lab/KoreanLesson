import {
  answersMatch,
  buildLessonExercises,
  type ExerciseKind,
  type ExerciseLesson,
  type PracticeExercise,
} from "./learning-exercises.ts";

export type ExamType = "midterm" | "final";
export type ExamAbility =
  | "pronunciation"
  | "listening"
  | "vocabulary"
  | "grammar"
  | "application";

export type ExamQuestion = PracticeExercise & {
  examQuestionId: string;
  sourceDay: number;
  ability: ExamAbility;
};

export type ExamWrongAnswer = {
  question: ExamQuestion;
  submittedAnswer: string;
};

export type ExamResult = {
  score: number;
  passed: boolean;
  correctCount: number;
  totalQuestions: number;
  abilityScores: Record<ExamAbility, number>;
  wrongAnswers: ExamWrongAnswer[];
};

export const EXAM_PASS_SCORE = 70;

export const examAbilityLabels: Record<ExamAbility, string> = {
  pronunciation: "發音",
  listening: "聽力",
  vocabulary: "單字",
  grammar: "文法",
  application: "應用",
};

const kinds: readonly ExerciseKind[] = [
  "choice",
  "match",
  "listen",
  "order",
  "fill",
  "correction",
  "translation",
  "dictation",
];

export function examQuestionCount(type: ExamType) {
  return type === "midterm" ? 20 : 30;
}

export function examCoverageDays(
  level: string,
  totalDays: number,
  type: ExamType,
) {
  if (type === "final") return totalDays;
  return level === "beginner" ? Math.min(10, totalDays) : Math.min(8, totalDays);
}

export function examAbilityForKind(kind: ExerciseKind): ExamAbility {
  if (kind === "listen" || kind === "dictation") return "listening";
  if (kind === "match") return "vocabulary";
  if (kind === "choice" || kind === "order") return "grammar";
  if (kind === "translation") return "application";
  return "pronunciation";
}

function seedFrom(value: string) {
  return Array.from(value).reduce(
    (seed, character) => (seed * 31 + character.charCodeAt(0)) >>> 0,
    2166136261,
  );
}

function seededShuffle<T>(items: readonly T[], seedValue: string) {
  const result = [...items];
  let seed = seedFrom(seedValue);
  for (let index = result.length - 1; index > 0; index -= 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const target = seed % (index + 1);
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

export function buildComprehensiveExam(
  lessons: readonly ExerciseLesson[],
  level: string,
  type: ExamType,
  attemptNumber = 1,
): ExamQuestion[] {
  const coverage = examCoverageDays(level, lessons.length, type);
  const scopedLessons = lessons.slice(0, coverage);
  const count = examQuestionCount(type);
  if (!scopedLessons.length) return [];

  const questions = Array.from({ length: count }, (_, index) => {
    const lesson = scopedLessons[index % scopedLessons.length];
    const kind = kinds[
      (index + Math.floor(index / scopedLessons.length)) % kinds.length
    ];
    const exercise = buildLessonExercises(lesson, level).find(
      (candidate) => candidate.kind === kind,
    );
    if (!exercise) {
      throw new Error(`Day ${lesson.day} is missing a ${kind} exercise.`);
    }
    return {
      ...exercise,
      examQuestionId: `${level}-${type}-${index + 1}-${exercise.id}`,
      sourceDay: lesson.day,
      ability: examAbilityForKind(exercise.kind),
      kicker: `${type === "midterm" ? "期中考" : "期末考"} · Day ${lesson.day} · ${exercise.kicker}`,
    };
  });

  return seededShuffle(
    questions,
    `${level}-${type}-attempt-${Math.max(1, attemptNumber)}`,
  );
}

export function scoreComprehensiveExam(
  questions: readonly ExamQuestion[],
  answers: Record<string, string>,
): ExamResult {
  const abilityBuckets = Object.keys(examAbilityLabels).reduce(
    (buckets, ability) => {
      buckets[ability as ExamAbility] = { correct: 0, total: 0 };
      return buckets;
    },
    {} as Record<ExamAbility, { correct: number; total: number }>,
  );
  const wrongAnswers: ExamWrongAnswer[] = [];
  let correctCount = 0;

  questions.forEach((question) => {
    const submittedAnswer = answers[question.examQuestionId] ?? "";
    const correct = answersMatch(
      submittedAnswer,
      question.answer,
      question.acceptedAnswers,
    );
    abilityBuckets[question.ability].total += 1;
    if (correct) {
      correctCount += 1;
      abilityBuckets[question.ability].correct += 1;
    } else {
      wrongAnswers.push({ question, submittedAnswer });
    }
  });

  const totalQuestions = questions.length;
  const score = totalQuestions
    ? Math.round((correctCount / totalQuestions) * 100)
    : 0;
  const abilityScores = Object.entries(abilityBuckets).reduce(
    (scores, [ability, bucket]) => {
      scores[ability as ExamAbility] = bucket.total
        ? Math.round((bucket.correct / bucket.total) * 100)
        : 0;
      return scores;
    },
    {} as Record<ExamAbility, number>,
  );
  return {
    score,
    passed: score >= EXAM_PASS_SCORE,
    correctCount,
    totalQuestions,
    abilityScores,
    wrongAnswers,
  };
}
