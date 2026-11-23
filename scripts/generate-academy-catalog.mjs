import { readFileSync, writeFileSync } from "node:fs";
import { CHAPTERS, SORTING_QUESTIONS } from "../frontend/src/data/academy.ts";

const catalog = {
  chapters: CHAPTERS.map((chapter) => ({
    id: chapter.id,
    items: chapter.items.map((item) => item.kind === "puzzle"
      ? { id: item.id, kind: item.kind, fen: item.fen, solution: item.solution }
      : {
        id: item.id,
        kind: item.kind,
        quizzes: Object.fromEntries((item.steps ?? []).flatMap((step, index) =>
          step.quiz ? [[`${item.id}:q${index}`, { fen: step.quiz.fen, answers: step.quiz.answers }]] : [])),
      }),
  })),
  sorting: SORTING_QUESTIONS.map(({ id, category, options }) => ({
    id, category, options: options.map(({ trait, correct }) => ({ trait, correct })),
  })),
};
for (const chapter of catalog.chapters) {
  for (const item of chapter.items) {
    if (item.kind === "lesson" && !Object.keys(item.quizzes).length) throw new Error(`Missing assessment for ${item.id}`);
  }
}
const output = new URL("../backend/models/academy_catalog.json", import.meta.url);
const json = JSON.stringify(catalog, null, 2) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(output, "utf8") !== json) throw new Error("Run node scripts/generate-academy-catalog.mjs");
} else {
  writeFileSync(output, json);
}
