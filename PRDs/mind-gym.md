# Mind Gym

Status: Implemented

Charter: [docs/CHARTER.md](../docs/CHARTER.md) · Plan: [mind-gym-plan.md](mind-gym-plan.md)

## Problem

Decked should be a mind gym that educates, revises and tests. Lessons and spaced
revision work for any subject, but nothing tests a learner across what they
have learned: questions in lessons and revision show the answer at once, name
the topic, and have no score to beat. The home screen does not show the three
jobs either.

## Functionality

1. **Test.** Up to 10 questions, spread over as many concepts as possible. A test
   on one goal asks about its learned skills. A test on everything also asks
   system design cards the learner last answered right and cards they wrote. The
   three sources take turns, so a big one cannot crowd out the others. No topic, hint or feedback is shown,
   and an answer can be changed until the learner goes on.
2. **Result.** A score, the previous score for the same scope, each concept's
   result, and every answer with its explanation. The first action firms up what
   was missed.
3. **Evidence.** A miss reopens the skill's lesson, or brings the card back for
   revision and as a rematch. A right answer counts as a spaced recall only when
   the skill or card was due, so tests cannot be used to rush
   mastery. Leaving early marks nothing.
4. **Home.** Learn, Revise and Test each say what they would do now and start it.
   First-time visitors see what the three are and choose a concept first.
5. **Continue.** Offers a test a week after the last one, once there are 8
   learned skills or cards to ask about: after due revision, before the next lesson.

## Decisions

- Test questions count toward the free daily allowance. A test is shortened to
  what is left of it.
- Tests use questions that lessons already have and never call the AI provider.
- Once a skill has more than three questions, up to two are kept for tests, so a
  score does not come from remembering an answer. An AI-written lesson has them
  after a learner with Pro revised it; until then a test asks the question seen
  longest ago. The price is that revision has fewer questions to rotate.
- Own cards can be tested before they are practiced: whoever wrote the answer is
  expected to know it. They stay out of the system design rank, as in practice.
- System design explanations name options by letter, so the results list every
  option of such a card with its letter.
- Until two cards or skills can be tested, Test leads system design learners to
  the world bosses.

## Follow-ups

- A placement test for a whole path, instead of a quick check per concept.
