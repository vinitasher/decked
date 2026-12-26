/* Starter library: complete learning paths that ship with Decked, so a learner
   without Pro can study something outside system design straight away. They are
   part of the code, so serving one never calls the AI provider or the cache.

   A concept holds its plan entry and its lesson. Shorthand:
   - sections: [heading, body, example], one per objective, in order.
   - questions: [objective, prompt, right answer, [three wrong answers], why].

   Learners' progress refers to concept ids, objective order and question order,
   so do not reorder or rename them once released. */

import { goalIdForName, validateLesson, validatePlan } from './learn.js';
import bayesTheorem from './starters/bayes-theorem.js';
import musicalScales from './starters/musical-scales.js';
import photosynthesis from './starters/photosynthesis.js';

const STARTERS = new Map([photosynthesis, bayesTheorem, musicalScales]
  .map(starter => [goalIdForName(starter.name), starter]));

export const STARTER_NAMES = [...STARTERS.values()].map(starter => starter.name);

export function starterPlan(goalId) {
  const starter = STARTERS.get(goalId);
  return starter
    ? validatePlan({ ...starter, domain: 'other' }, { id: goalId, name: starter.name }) : null;
}

export function starterLesson(goalId, conceptId) {
  const concept = STARTERS.get(goalId)?.concepts.find(item => item.id === conceptId);
  if (!concept) return null;
  const lesson = validateLesson({
    ...concept,
    sections: concept.sections.map(([heading, body, example], objective) => ({ objective, heading, body, example })),
    questions: concept.questions.map(([objective, prompt, right, wrong, explanation], index) => {
      const correct = index % 4;
      return { objective, prompt, options: [...wrong.slice(0, correct), right, ...wrong.slice(correct)], correct, explanation };
    })
  }, concept);
  return { ...lesson, checked: true };
}
