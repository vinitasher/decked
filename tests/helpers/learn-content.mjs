/* A small, valid path and its lessons, as the provider would return them. */
export function rawPlan() {
  return {
    title: 'Photosynthesis',
    summary: 'How plants turn light into chemical energy. You will be able to trace every step.',
    domain: 'other',
    concepts: [
      { id: 'light-energy', title: 'Light as energy', summary: 'What light carries and how matter absorbs it.', stage: 'foundation', prerequisites: [], objectives: ['Explain what a photon carries', 'Predict which colours a pigment absorbs'] },
      { id: 'chloroplast-structure', title: 'Inside the chloroplast', summary: 'The parts of the organelle and what each does.', stage: 'foundation', prerequisites: [], objectives: ['Name the parts of a chloroplast', 'Explain why the membranes are stacked'] },
      { id: 'light-reactions', title: 'The light reactions', summary: 'How light energy becomes ATP and NADPH.', stage: 'core', prerequisites: ['light-energy', 'chloroplast-structure'], objectives: ['Trace an electron from water to NADPH', 'Explain how a gradient makes ATP'] },
      { id: 'photosynthesis-overview', title: 'Photosynthesis as a whole', summary: 'How the stages depend on each other.', stage: 'target', prerequisites: ['light-reactions'], objectives: ['Explain how the two stages feed each other', 'Predict the effect of removing light'] }
    ]
  };
}

export function rawLesson(concept) {
  return {
    intro: `This step answers one question about ${concept.title.toLowerCase()}, building on what you know.`,
    sections: concept.objectives.map((text, objective) => ({
      objective,
      heading: `Part ${objective + 1} of ${concept.title}`,
      body: `${text}. This paragraph teaches the idea from first principles, and defines each new term when it first appears.\n\nA second paragraph connects it to the step before.`,
      example: 'A leaf in red light at 680 nm absorbs strongly and keeps working.'
    })),
    misconceptions: ['Plants do not get their mass from soil. Most of it comes from carbon dioxide.'],
    recap: 'Light is captured first. The captured energy is then stored in chemical bonds.',
    questions: concept.objectives.flatMap((text, objective) => [0, 1, 2].map(n => ({
      objective,
      prompt: `${concept.title}, part ${objective + 1}, question ${n + 1}?`,
      options: ['Right answer', 'Tempting mistake', 'Half-true claim', 'Unrelated fact'],
      correct: 0,
      explanation: 'The right answer follows directly from the definition in this part.'
    })))
  };
}
