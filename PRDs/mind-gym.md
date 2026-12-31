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

1. **Test.** Up to 10 questions on learned skills, from one goal or all of them,
   spread over as many concepts as possible. No topic, hint or feedback is shown,
   and an answer can be changed until the learner goes on.
2. **Result.** A score, the previous score for the same scope, each concept's
   result, and every answer with its explanation. The first action firms up what
   was missed.
3. **Evidence.** A miss reopens the skill's lesson. A right answer counts as a
   spaced recall only when the skill was due, so tests cannot be used to rush
   mastery. Leaving early marks nothing.
4. **Home.** Learn, Revise and Test each say what they would do now and start it.
   First-time visitors see what the three are and choose a concept first.
5. **Continue.** Offers a test a week after the last one, once 8 skills are
   learned: after due revision, before the next lesson.

## Decisions

- Test questions count toward the free daily allowance. A test is shortened to
  what is left of it.
- Tests use questions that lessons already have and never call the AI provider.
- For learners who only practice system design, Test leads to the world bosses.

## Follow-ups

- System design cards and own cards in the same test.
- A placement test for a whole path, instead of a quick check per concept.
