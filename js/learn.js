/* Learning goals on screen: start a goal, walk its path, study one concept at
   a time, revise what was learned, and test it. The rules live in js/mastery.js; this
   file loads content, renders it and records answers. Extends APP, so it loads
   after js/app.js and before the app boots on DOMContentLoaded. */

const LEARN_STATUS_LABELS = Object.freeze({
  known: 'Known from your practice',
  mastered: 'Mastered',
  learned: 'Learned, in revision',
  learning: 'In progress',
  ready: 'Ready to learn',
  later: 'Later'
});

const LEARN_MODE_LABELS = Object.freeze({
  learn: 'Try it',
  recap: 'Recap',
  retry: 'Second try',
  review: 'Revision',
  check: 'Quick check',
  test: 'Test'
});

Object.assign(APP, {
  _learnState: null,
  _learnSession: null,
  _learnPending: null,
  _lessonRequests: new Map(),
  _writtenLessons: new Map(),
  _freshened: new Set(),

  /* Learning state of the current profile, normalized once per profile object
     (a sync or an account switch replaces the profile). */
  _learning() {
    if (!this._learnState || this.profile.learning !== this._learnState) {
      this._learnState = normalizeLearningState(this.profile.learning);
      this.profile.learning = this._learnState;
    }
    return this._learnState;
  },

  /* Totals across every goal, for the dashboard and achievements. */
  _learnTotals() {
    const state = this._learning();
    const totals = { answered: 0, correct: 0, learned: 0, mastered: 0, due: dueObjectives(state).length };
    for (const { results } of Object.values(state.concepts)) {
      for (const result of results) {
        totals.answered += (result?.right || 0) + (result?.wrong || 0);
        totals.correct += result?.right || 0;
      }
      if (results.every(isObjectivePassed)) totals.learned++;
      if (results.every(isObjectiveMastered)) totals.mastered++;
    }
    return totals;
  },

  _learnGoal(goalId) {
    return this._learning().goals.find(goal => goal.id === goalId) || null;
  },

  /* Only plans about software systems share ids with Decked's drill topics;
     "replication" in a biology plan is a different concept. */
  _learnKnown(goal) {
    return id => goal.domain === 'software-systems'
      && Object.prototype.hasOwnProperty.call(TOPIC_CATALOG, id)
      && isPrerequisiteUnderstood(this.profile.topicScores[id]);
  },

  _learnStep(goal) {
    return nextStep(goal, this._learning(), this._learnKnown(goal), Date.now(), id => this._canOpenLesson(goal, id));
  },

  /* Without Pro only lessons that already exist can be opened. Until the server
     has said which ones do, assume that they all can. */
  _canOpenLesson(goal, conceptId) {
    const written = this._writtenLessons.get(goal.id);
    return currentPlan === 'pro' || !written || written.has(conceptId);
  },

  /* Ask once per visit which lessons of a goal exist. */
  async _loadWrittenLessons(goal) {
    if (!currentPlanKnown || currentPlan === 'pro' || this._writtenLessons.has(goal.id)) return;
    this._writtenLessons.set(goal.id, null);
    try {
      const plan = await this._learnFetch('plan', { name: goal.name, level: String(goal.level), lessons: '1' });
      if (plan.id !== goal.id || !Array.isArray(plan.written)) return;
      this._writtenLessons.set(goal.id, new Set(plan.written));
      if (['welcome', 'learn'].includes(this._currentRoute())) this.renderDeckStats();
    } catch (_) { /* every lesson stays offered; opening one explains itself */ }
  },

  _learnTitle(goal) {
    return goal.level > 1 ? `${goal.title}, level ${goal.level}` : goal.title;
  },

  _learnParagraphs(text) {
    return String(text).split(/\n+/).filter(part => part.trim())
      .map(part => `<p>${this._escapeHtml(part)}</p>`).join('');
  },

  /* ——— Content ——— */

  async _learnFetch(path, params) {
    let response;
    try {
      response = await fetch(`${SERVER_BASE}/api/learn/${path}?${new URLSearchParams(params)}`, { headers: apiHeaders() });
    } catch (_) {
      throw Object.assign(new Error('offline'), { code: 'offline' });
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(body.error || `HTTP ${response.status}`), { code: body.code || 'unavailable', similar: body.similar });
    return body;
  },

  _learnErrorHtml(error) {
    if (error?.code === 'pro_required') return 'This one isn’t in Decked’s library yet, and writing it needs Pro.';
    if (error?.code === 'daily_limit') {
      return `That’s all ${appConfig.freeDailyCardLimit} free questions for today. Everything you answered is saved, and you can go on ${this._learnWhen(this._nextUtcDay())}. You can still read lessons.`;
    }
    if (error?.code === 'invalid_name') return 'Type a concept name of up to 80 characters, using letters and numbers.';
    if (error?.code === 'offline') return 'Couldn’t reach Decked. Check your connection and try again.';
    if (error?.code === 'goal_limit') return `You already follow ${MASTERY.MAX_GOALS} goals. Remove one to start another.`;
    return 'Couldn’t write this right now. Nothing was lost; please try again.';
  },

  /* What the learner can do about an error. Trying again never helps when the
     content needs Pro, so offer what does. */
  _learnErrorActions(error, retry) {
    const similar = (error?.similar || []).map(name =>
      `<button type="button" class="btn btn-primary" onclick="APP.startExample(this)">${this._escapeHtml(name)}</button>`).join(' ');
    if (similar) return `<p class="learn-hint">Did you mean this free path?</p> ${similar} ${upgradeButton('Upgrade to Pro', 'btn btn-outline')}`;
    return ['pro_required', 'daily_limit'].includes(error?.code)
      ? `${upgradeButton('Upgrade to Pro', 'btn btn-primary')} <button type="button" class="btn btn-outline" onclick="APP.backFromLearnError()">${error.code === 'daily_limit' ? 'Back' : 'See what you can learn now'}</button>`
      : `<button type="button" class="btn btn-primary" onclick="APP.${retry}()">Try again</button>`;
  },

  backFromLearnError() {
    if (this._currentRoute() === 'learn-session') { this.leaveLearnSession(); return; }
    this._learnPending = null;
    this._chooseConcept();
  },

  /* One lesson: from memory, this browser, or the server's shared library. */
  _loadLesson(goalId, conceptId) {
    const key = `sdf_lesson_${goalId}:${conceptId}`;
    if (this._lessonRequests.has(key)) return this._lessonRequests.get(key);
    const request = (async () => {
      let copy = null;
      try {
        const stored = JSON.parse(localStorage.getItem(key) || 'null');
        if (stored?.concept === conceptId && Array.isArray(stored.questions)) copy = stored;
      } catch (_) { /* unreadable local copy: load it again */ }
      // A copy from before answers and explanations were checked may hold wrong ones.
      if (copy?.checked && copy.explained) return copy;
      let lesson;
      for (let attempt = 0; !lesson; attempt++) {
        try {
          lesson = await this._learnFetch('lesson', { goal: goalId, concept: conceptId });
        } catch (error) {
          if (copy?.checked) return copy;
          // A plan written seconds ago may not have reached this server yet.
          if (error.code !== 'plan_missing' || attempt >= 4) throw error;
          await new Promise(resolve => setTimeout(resolve, 3000 * (attempt + 1)));
        }
      }
      try { localStorage.setItem(key, JSON.stringify(lesson)); } catch (_) { /* full storage: the server keeps it */ }
      return lesson;
    })();
    this._lessonRequests.set(key, request);
    request.catch(() => this._lessonRequests.delete(key));
    return request;
  },

  /* Fetch new questions for the lessons being revised, for the next revision, so
     the learner recalls ideas and not answers. Writing them takes a while and
     needs Pro; without it, this only picks up what others already added. */
  async _freshenLessons(lessons) {
    for (const [goalId, lesson] of lessons) {
      const key = `sdf_lesson_${goalId}:${lesson.concept}`;
      if (lesson.extended || this._freshened.has(key)) continue;
      this._freshened.add(key);
      try {
        const fresh = await this._learnFetch('lesson', { goal: goalId, concept: lesson.concept, more: '1' });
        if (!fresh.extended) continue;
        this._lessonRequests.set(key, Promise.resolve(fresh));
        localStorage.setItem(key, JSON.stringify(fresh));
      } catch (_) { /* the lesson works without them */ }
    }
  },

  /* Have the next new lesson written while the learner is busy, so they do not
     wait for it. Skipped on the free plan, which cannot write lessons. */
  _prefetchLesson(goal, currentId = null) {
    if (currentPlan !== 'pro') return;
    const next = classifyGoal(goal, this._learning(), this._learnKnown(goal))
      .find(item => !item.entry && item.status !== 'known' && item.missing.every(id => id === currentId));
    if (next) this._loadLesson(goal.id, next.concept.id).catch(() => {});
  },

  /* ——— Starting a goal ——— */

  submitLearnGoal() {
    const input = document.getElementById('learn-input');
    const name = String(input?.value || '').trim();
    if (!name) { input?.focus(); return null; }
    input.value = '';
    return this.startGoal(name);
  },

  /* The examples are complete paths that ship with Decked. */
  startExample(button) {
    this._learnPending = null;
    return this.startGoal(button.textContent.trim());
  },

  /* Learn a concept that is already on the world map. Library titles such as
     "Replication" need their field to be unambiguous. */
  startGoalForConcept(topic) {
    const title = (WIKI || {})[topic]?.title || formatPrerequisiteLabel(topic);
    return this.startGoal(isCustomConcept(this._game(), topic) ? title : `${title} (system design)`);
  },

  async startGoal(name, level = 1) {
    if (this._learnPending?.loading) {
      // One path at a time: show the one being written.
      this._navigate('learn');
      this.showLearnGoal('');
      return null;
    }
    const pending = { name, level, loading: true, error: null };
    this._learnPending = pending;
    this._navigate('learn');
    this.showScreen('learn');
    this.showLearnGoal('');
    try {
      const plan = await this._learnFetch('plan', { name, level: String(level) });
      const goal = addGoal(this._learning(), plan);
      if (!goal) throw Object.assign(new Error('goal limit'), { code: 'goal_limit' });
      this.saveProfile();
      this._learnPending = null;
      this._prefetchLesson(goal);
      // The learner may have moved on while the plan was being written.
      if (this._currentRoute() === 'learn') this.openLearnGoal(goal.id);
      else this._gameToast(`🎯 Your path to ${this._learnTitle(goal)} is ready`);
      return goal;
    } catch (error) {
      pending.loading = false;
      pending.error = error;
      if (this._currentRoute() === 'learn') this.showLearnGoal();
      return null;
    }
  },

  retryLearnGoal() {
    const pending = this._learnPending;
    return pending ? this.startGoal(pending.name, pending.level) : null;
  },

  removeLearnGoal(goalId) {
    const goal = this._learnGoal(goalId);
    if (!goal || !window.confirm(`Stop learning ${this._learnTitle(goal)}? What you have learned is kept if you start it again.`)) return;
    removeGoal(this._learning(), goalId);
    this.saveProfile();
    this.showScreen('welcome');
    this.renderDeckStats();
  },

  /* ——— Home ——— */

  renderLearnHome() {
    const list = document.getElementById('learn-goals');
    if (!list) return;
    const state = this._learning();
    const card = goal => {
      const progress = goalProgress(classifyGoal(goal, state, this._learnKnown(goal)));
      const id = this._escapeHtml(goal.id);
      return `<li class="learn-goal-card">
        <button type="button" class="learn-goal-open" onclick="APP.openLearnGoal('${id}')">
          <strong>${this._escapeHtml(this._learnTitle(goal))}</strong>
          <span>${progress.learnedConcepts} of ${progress.concepts} concepts learned · ${progress.percent}% mastered</span>
          ${this._learnBarHtml(progress.percent)}
        </button>
        ${this._learnActionHtml(goal, 'btn-sm')}
      </li>`;
    };
    const groups = goalsBySubject(state.goals);
    // Paths from before subjects were recorded need no "Other" heading alone.
    const heading = subject => groups.length === 1 && subject === OTHER_SUBJECTS ? '' : `<h3>${this._escapeHtml(subject)}</h3>`;
    list.innerHTML = groups.map(({ subject, goals }) => `<section class="learn-subject">
        ${heading(subject)}
        <ul class="learn-goals">${goals.map(card).join('')}</ul>
      </section>`).join('');
    this._renderExamples(state.goals);
    state.goals.forEach(goal => this._loadWrittenLessons(goal));
    this._renderGym();
    if (this._currentRoute() === 'learn') this.showLearnGoal();
  },

  /* ——— Learn, revise, test ———
     The three things Decked is for (docs/CHARTER.md), each with what it would
     do now. `run` is null when there is nothing to do there yet. */

  _gymStations() {
    const state = this._learning();
    const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

    const learn = { note: 'Pick a concept in any subject.', label: 'Pick a concept', run: () => this._chooseConcept() };
    const goal = state.goals.find(item => this._learnStep(item).type === 'learn');
    if (goal) {
      const { conceptId } = this._learnStep(goal);
      const title = goal.concepts.find(item => item.id === conceptId).title;
      Object.assign(learn, {
        note: `Next: ${title}, on your path to ${this._learnTitle(goal)}.`,
        label: this._learnVerb(conceptId), run: () => this.startLearnConcept(goal.id, conceptId)
      });
    }

    const ideas = dueObjectives(state).length;
    const cards = this._dueReviewCount();
    const revise = { note: 'What you learn comes back here before you forget it.', label: 'Revise', run: null };
    if (ideas || cards) {
      const due = [ideas && plural(ideas, 'idea'), cards && plural(cards, 'practice card')].filter(Boolean);
      revise.note = `${due.join(' and ')} due now.`;
      revise.run = ideas ? () => this.startLearnReview() : () => this.startSession();
    } else {
      const times = state.goals.map(item => nextReviewTime(item, state)).filter(Boolean);
      if (times.length) revise.note = `Nothing is due. The next idea comes back ${this._learnWhen(Math.min(...times))}.`;
    }

    const skills = this._testItems().length;
    const last = state.tests[state.tests.length - 1];
    const test = { note: 'Opens once you have learned a concept or practiced a few cards.', label: 'Test me', run: null };
    if (skills >= MASTERY.TEST_MIN) {
      test.note = `${plural(Math.min(skills, MASTERY.TEST_QUESTIONS), 'question')} on what you have learned, marked at the end.${last ? ` Last score: ${this._testPercent(last)}%.` : ''}`;
      test.run = () => this.startLearnTest();
    } else if (this._practicesSystemDesign()) {
      Object.assign(test, { note: 'Take on a world boss in system design.', label: 'Find a boss', run: () => this.showConceptLab() });
    }
    return { learn, revise, test };
  },

  _renderGym() {
    for (const [name, { note, label, run }] of Object.entries(this._gymStations())) {
      const noteEl = document.getElementById(`gym-${name}-note`);
      const button = document.getElementById(`gym-${name}-btn`);
      if (noteEl) noteEl.textContent = note;
      if (button) { button.textContent = label; button.disabled = !run; }
    }
  },

  openGymStation(name) {
    return this._gymStations()[name].run?.() ?? null;
  },

  _testPercent({ right, total }) {
    return Math.round(100 * right / total);
  },

  /* Offer each ready-made path until the learner follows it. */
  _renderExamples(goals) {
    const followed = new Set(goals.map(goal => goal.name));
    let offered = 0;
    document.querySelectorAll('#learn-examples button').forEach(button => {
      const taken = followed.has(button.textContent.trim());
      button.classList[taken ? 'add' : 'remove']('hidden');
      if (!taken) offered++;
    });
    document.getElementById('learn-examples')?.classList[offered ? 'remove' : 'add']('hidden');
  },

  /* Statistics: progress per subject, counting each concept once. */
  renderLearnStats() {
    const el = document.getElementById('learn-stats');
    if (!el) return;
    const state = this._learning();
    if (!state.goals.length) {
      el.innerHTML = '<p>Start a learning goal on the dashboard to see each subject here.</p>';
      return;
    }
    const totals = this._learnTotals();
    el.innerHTML = goalsBySubject(state.goals).map(({ subject, goals }) => {
      const concepts = new Map(goals.flatMap(goal => classifyGoal(goal, state, this._learnKnown(goal)))
        .map(item => [item.concept.id, item]));
      const progress = goalProgress([...concepts.values()]);
      return `<div class="learn-stat-row">
        <strong>${this._escapeHtml(subject)}</strong>
        <span>${progress.learnedConcepts} of ${progress.concepts} concepts learned · ${progress.percent}% mastered</span>
        ${this._learnBarHtml(progress.percent)}
      </div>`;
    }).join('') + (totals.answered
      ? `<p>${totals.answered} question${totals.answered === 1 ? '' : 's'} answered in lessons, ${Math.round(100 * totals.correct / totals.answered)}% right.</p>` : '')
      + (state.tests.length
        ? `<p>Latest test scores, oldest first: ${state.tests.slice(-5).map(item => `${this._testPercent(item)}%`).join(', ')}.</p>` : '');
  },

  _learnBarHtml(percent) {
    return `<span class="learn-bar" aria-hidden="true"><span style="width:${percent}%"></span></span>`;
  },

  _learnWhen(time) {
    const hours = Math.max(1, Math.ceil((time - Date.now()) / 3600000));
    if (hours < 24) return `in ${hours} hour${hours === 1 ? '' : 's'}`;
    const days = Math.round(hours / 24);
    return `in ${days} day${days === 1 ? '' : 's'}`;
  },

  /* "Firm up" when the concept was taught before and only some skills are open. */
  _learnVerb(conceptId) {
    const entry = this._learning().concepts[conceptId];
    return entry?.results.some(isObjectivePassed) ? 'Firm up' : 'Learn';
  },

  /* The next action for a goal, and a way to skip what the learner knows. */
  _learnActionHtml(goal, size = '') {
    const step = this._learnStep(goal);
    if (step.type === 'wait') return `<p class="learn-next-note">All learned. Next revision ${this._learnWhen(step.until)}.</p>`;
    if (step.type === 'done') return '<p class="learn-next-note">🏆 Mastered. Decked will keep revising it with you.</p>';
    if (step.type === 'locked') {
      const title = this._escapeHtml(goal.concepts.find(item => item.id === step.conceptId).title);
      return `<p class="learn-next-note">You have finished every lesson written so far. Writing the next one, ${title}, needs Pro. ${upgradeButton('Upgrade to Pro')}</p>`;
    }
    const label = step.type === 'review'
      ? `▶ Revise ${step.reviews.length} idea${step.reviews.length === 1 ? '' : 's'}`
      : `▶ ${this._learnVerb(step.conceptId)} ${this._escapeHtml(goal.concepts.find(item => item.id === step.conceptId).title)}`;
    const goalId = this._escapeHtml(goal.id);
    // Someone who knows the next concept should not have to look for the check.
    const check = step.type === 'learn' && !this._learning().concepts[step.conceptId]
      ? ` <button type="button" class="btn btn-outline ${size}" onclick="APP.startLearnCheck('${goalId}','${this._escapeHtml(step.conceptId)}')">I know this: quick check</button>` : '';
    return `<button type="button" class="btn btn-primary ${size}" onclick="APP.continueLearnGoal('${goalId}')">${label}</button>${check}`;
  },

  /* ——— Goal page ——— */

  openLearnGoal(goalId) {
    this._navigate('learn/' + encodeURIComponent(goalId));
    this.showScreen('learn');
    this.showLearnGoal(goalId);
  },

  _routeLearnGoalId() {
    const match = String(window.location.hash || '').match(/^#\/learn\/([^/]+)/);
    if (!match) return '';
    try { return decodeURIComponent(match[1]); } catch (_) { return ''; }
  },

  showLearnGoal(goalId = this._routeLearnGoalId()) {
    const el = document.getElementById('learn-content');
    if (!el) return;
    if (!goalId) {
      if (!this._learnPending) {
        this.showScreen('welcome');
        this.renderDeckStats();
        return;
      }
      const { name, loading, error } = this._learnPending;
      el.innerHTML = `<h1>${this._escapeHtml(name)}</h1>` + (loading
        ? `<div class="learn-panel" role="status"><p><strong>Breaking it down into everything it depends on…</strong></p>
           <p>A concept nobody has asked for yet can take up to a minute and a half. After that it loads at once.</p>
           <div class="learn-loading" aria-hidden="true"><span></span></div></div>`
        : `<div class="learn-panel" role="alert"><p>${this._learnErrorHtml(error)}</p>
           <div class="learn-actions">${this._learnErrorActions(error, 'retryLearnGoal')}</div></div>`);
      return;
    }
    const goal = this._learnGoal(goalId);
    if (!goal) {
      el.innerHTML = '<h1>Not one of your goals</h1><p>You aren’t learning this concept yet. Start it from the dashboard.</p>';
      return;
    }
    const classified = classifyGoal(goal, this._learning(), this._learnKnown(goal));
    const progress = goalProgress(classified);
    const untouched = classified.every(item => !item.entry);
    const id = this._escapeHtml(goal.id);
    const unwritten = goal.concepts.filter(concept => !this._canOpenLesson(goal, concept.id)).length;
    const deeper = goal.level < 3 && progress.learnedConcepts === progress.concepts
      && !this._learning().goals.some(item => item.name === goal.name && item.level === goal.level + 1);
    el.innerHTML = `<span class="eyebrow">${planSubject(goal) === OTHER_SUBJECTS ? 'Your path' : this._escapeHtml(planSubject(goal))}</span>
      <h1>${this._escapeHtml(this._learnTitle(goal))}</h1>
      <p class="screen-intro">${this._escapeHtml(goal.summary)}</p>
      <div class="learn-panel">
        <p class="learn-progress-text"><strong>${progress.percent}% mastered</strong> · ${progress.learnedConcepts} of ${progress.concepts} concepts learned · ${progress.passed} of ${progress.objectives} skills passed</p>
        ${this._learnBarHtml(progress.percent)}
        ${this._learnActionHtml(goal)}
        ${testableObjectives(this._learning(), [goal]).length >= MASTERY.TEST_MIN ? `<button type="button" class="btn btn-outline" onclick="APP.startLearnTest('${id}')">🎯 Test me on this</button>` : ''}
        ${deeper ? `<button type="button" class="btn btn-outline" onclick="APP.deepenLearnGoal('${id}')">⬇ Go deeper: level ${goal.level + 1}${currentPlan === 'pro' ? '' : ' (Pro)'}</button>` : ''}
        ${unwritten ? `<p class="learn-hint">${goal.concepts.length - unwritten} of ${goal.concepts.length} lessons are written and free. Writing the others needs Pro.</p>` : ''}
        ${untouched ? '<p class="learn-hint">Know some of this already? Pass a quick check and Decked skips the lesson and only revises it.</p>' : ''}
      </div>
      <h2>Your path, from the ground up</h2>
      <ol class="learn-path">${classified.map(item => this._learnConceptHtml(goal, item)).join('')}</ol>
      <p class="learn-disclaimer">Paths, lessons and questions are written by AI and can contain mistakes. Check anything important against another source.</p>
      <button type="button" class="learn-remove" onclick="APP.removeLearnGoal('${id}')">Stop learning this</button>`;
  },

  _learnConceptHtml(goal, { concept, entry, status, missing }) {
    const titleOf = id => goal.concepts.find(item => item.id === id)?.title || id;
    const args = `'${this._escapeHtml(goal.id)}','${this._escapeHtml(concept.id)}'`;
    const button = (method, label) =>
      `<button type="button" class="btn btn-sm btn-outline" onclick="APP.${method}(${args})">${label}</button>`;
    const actions = [];
    const locked = !entry && status !== 'known' && !this._canOpenLesson(goal, concept.id);
    if (locked) {
      actions.push(upgradeButton('Write this lesson with Pro', 'btn btn-sm btn-outline'));
    } else if (!entry) {
      actions.push(button('startLearnConcept', status === 'ready' ? 'Start lesson' : status === 'known' ? 'Learn it anyway' : 'Start anyway'));
      if (status !== 'known') actions.push(button('startLearnCheck', 'I know this: quick check'));
    } else {
      if (status === 'learning') actions.push(button('startLearnConcept', 'Continue'));
      actions.push(button('readLearnConcept', 'Read the lesson'));
    }
    if (concept.stage !== 'target') actions.push(button('splitLearnConcept', `Break this down further${currentPlan === 'pro' ? '' : ' (Pro)'}`));
    const objectives = (entry?.objectives || concept.objectives).map((objective, index) => {
      const result = entry?.results[index];
      const [mark, text] = status === 'known' || isObjectiveMastered(result) ? ['★', 'mastered']
        : isObjectivePassed(result) ? ['✓', 'passed'] : ['○', 'not passed yet'];
      const waiting = status !== 'known' && isObjectivePassed(result) && !result.freshCorrect
        && result.spaced >= MASTERY.SPACED_RECALLS;
      return `<li><span aria-hidden="true">${mark}</span> ${this._escapeHtml(objective)}<span class="sr-only"> (${text})</span>${waiting ? ' · Mastery needs a correct first attempt on a new question.' : ''}</li>`;
    }).join('');
    const needs = missing.length
      ? `Learn first: ${missing.map(titleOf).join(', ')}`
      : concept.prerequisites.length ? `Builds on: ${concept.prerequisites.map(titleOf).join(', ')}` : '';
    return `<li class="learn-concept is-${status}">
      <details${status === 'learning' ? ' open' : ''}>
        <summary><span class="learn-concept-title">${this._escapeHtml(concept.title)}</span><span class="learn-status">${locked ? 'Not written yet' : LEARN_STATUS_LABELS[status]}</span></summary>
        <p>${this._escapeHtml(concept.summary)}</p>
        ${needs ? `<p class="learn-needs">${this._escapeHtml(needs)}</p>` : ''}
        <ul class="learn-objectives">${objectives}</ul>
        <div class="learn-actions">${actions.join('')}</div>
      </details>
    </li>`;
  },

  deepenLearnGoal(goalId) {
    const goal = this._learnGoal(goalId);
    return goal ? this.startGoal(goal.name, goal.level + 1) : null;
  },

  /* A concept that is still too big becomes a goal of its own. */
  splitLearnConcept(goalId, conceptId) {
    const goal = this._learnGoal(goalId);
    const concept = goal?.concepts.find(item => item.id === conceptId);
    if (!concept) return null;
    const context = ` (${goal.title})`;
    return this.startGoal(concept.title + (concept.title.length + context.length <= 80 ? context : ''));
  },

  /* ——— Study sessions ——— */

  continueLearnGoal(goalId) {
    const goal = this._learnGoal(goalId);
    if (!goal) return null;
    const step = this._learnStep(goal);
    if (step.type === 'learn') return this._startLearnSession({ goalId, mode: 'learn', conceptId: step.conceptId, reviews: step.reviews });
    if (step.type === 'review') return this._startLearnSession({ goalId, mode: 'review', reviews: step.reviews });
    this.openLearnGoal(goalId);
    return null;
  },

  startLearnConcept(goalId, conceptId) {
    return this._startLearnSession({ goalId, mode: 'learn', conceptId, reviews: [] });
  },

  startLearnCheck(goalId, conceptId) {
    return this._startLearnSession({ goalId, mode: 'check', conceptId, reviews: [] });
  },

  readLearnConcept(goalId, conceptId) {
    return this._startLearnSession({ goalId, mode: 'read', conceptId, reviews: [] });
  },

  /* Revise across every goal, whatever subject it came from. */
  startLearnReview() {
    return this._startLearnSession({ goalId: null, mode: 'review', reviews: dueObjectives(this._learning()).slice(0, MASTERY.REVIEW_SESSION) });
  },

  /* Everything a test can ask about: learned skills and, unless the test is on
     one goal, practice cards. */
  _testItems(goal = null) {
    const skills = testableObjectives(this._learning(), goal ? [goal] : undefined);
    return goal ? skills : [...skills, ...this._testableCards()];
  },

  /* Cards the learner got right the last time, and cards they wrote and have not
     practiced yet: whoever wrote the answer is expected to know it. */
  _testableCards() {
    const history = this.profile.cardHistory || {};
    const scenarios = new Set();
    const items = [];
    for (const id of new Set([...this._myCards().map(card => card.id), ...Object.keys(history)])) {
      const record = history[id];
      if (record && (!(record.timesCorrect > 0) || record.lastCorrect === false)) continue;
      const card = this._resolveCardContent(id);
      if (!card?.options.some(option => option.id === card.correct) || scenarios.has(card.scenario)) continue;
      scenarios.add(card.scenario);
      items.push({ source: isPlainCard(card) ? 'own' : 'system-design', conceptId: `card:${card.topic}`, card });
    }
    return items;
  },

  /* Test what was learned, in one goal or across everything. */
  startLearnTest(goalId = null) {
    const goal = goalId ? this._learnGoal(goalId) : null;
    const count = Math.min(MASTERY.TEST_QUESTIONS, Math.max(1, this._freeQuestionsRemaining()));
    const reviews = buildTest(this._testItems(goal), count);
    if (!reviews.length) return null;
    return this._startLearnSession({ goalId: goal?.id || null, mode: 'test', reviews });
  },

  async _startLearnSession({ goalId, mode, conceptId = null, reviews }) {
    const goal = goalId ? this._learnGoal(goalId) : null;
    const session = {
      goalId, mode, conceptId, reviews, lessons: {}, steps: [], index: 0, retries: {}, answers: [], combo: 0, error: null,
      title: conceptId ? goal.concepts.find(item => item.id === conceptId).title : mode === 'test' ? 'Test' : 'Revision', ready: false
    };
    this._learnSession = session;
    this._sessionXp = 0;
    this._rememberLearnSession({ goalId, mode, conceptId });
    this._navigate('learn-session');
    this.showScreen('learn-session');
    if (mode !== 'read' && this._freeQuestionsRemaining() <= 0) { this._stopAtDailyLimit(session); return null; }
    this.renderLearnSession();
    const state = this._learning();
    try {
      if (conceptId) {
        const source = state.concepts[conceptId]?.goalId || goalId;
        session.lessons[conceptId] = await this._loadLesson(source, conceptId);
      }
      const reviewIds = [...new Set(reviews.filter(item => !item.card).map(item => item.conceptId))];
      await Promise.all(reviewIds.map(async id => {
        try {
          session.lessons[id] = await this._loadLesson(state.concepts[id].goalId, id);
        } catch (error) {
          // A warm-up is optional; a session that is only revision or a test is not.
          if (mode === 'review' || mode === 'test') session.error = error;
        }
      }));
    } catch (error) {
      session.error = error;
    }
    if (this._learnSession !== session) return null;
    const usable = reviews.filter(item => item.card || session.lessons[item.conceptId]);
    if (mode !== 'test') this._freshenLessons([...new Set(usable.map(item => item.conceptId))]
      .map(id => [state.concepts[id].goalId, session.lessons[id]]));
    session.steps = usable.map(item => ({ type: 'question', conceptId: item.conceptId, objective: item.objective, card: item.card, mode: mode === 'test' ? 'test' : 'review' }));
    if (usable.length) session.error = conceptId && !session.lessons[conceptId] ? session.error : null;
    if (conceptId && session.lessons[conceptId]) {
      const current = this._learning();
      if (mode === 'read') {
        session.steps = session.lessons[conceptId].sections.map(section => ({ type: 'teach', conceptId, objective: section.objective }));
      } else {
        const entry = ensureConcept(current, goal, conceptId);
        session.steps.push(...(mode === 'check'
          ? pendingObjectives(entry).map(objective => ({ type: 'question', conceptId, objective, mode: 'check' }))
          : lessonSteps(entry, conceptId)));
      }
    }
    session.ready = !session.error;
    if (session.ready && mode === 'learn') this._prefetchLesson(goal, conceptId);
    this.renderLearnSession();
    return session;
  },

  _stopAtDailyLimit(session) {
    session.error = { code: 'daily_limit' };
    this.renderLearnSession();
  },

  _nextUtcDay() {
    const now = new Date();
    return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  },

  /* What this tab is studying, so that a reload can go on with it. */
  _rememberLearnSession(value) {
    try {
      if (value) sessionStorage.setItem('sdf_learn_session', JSON.stringify(value));
      else sessionStorage.removeItem('sdf_learn_session');
    } catch (_) { /* no session storage: a reload opens the dashboard */ }
  },

  retryLearnSession() {
    const session = this._learnSession;
    return session ? this._startLearnSession(session) : null;
  },

  /* The steps live in memory, but every answer is already saved. After a reload
     the same concept starts again from its first unfinished objective. */
  resumeLearnSession() {
    if (this._learnSession) { this.renderLearnSession(); return; }
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem('sdf_learn_session') || 'null'); } catch (_) { /* unreadable: start from the dashboard */ }
    const goal = this._learnGoal(saved?.goalId);
    if (saved?.mode === 'test') {
      // Nothing of an unfinished test was marked, so a reload begins a new one.
      if (this.startLearnTest(goal?.id)) return;
    } else if (saved?.mode === 'review') {
      const due = dueObjectives(this._learning(), goal ? [goal] : undefined).slice(0, MASTERY.REVIEW_SESSION);
      if (due.length) { this._startLearnSession({ goalId: goal?.id || null, mode: 'review', reviews: due }); return; }
    } else if (goal?.concepts.some(item => item.id === saved.conceptId)) {
      this._startLearnSession({ goalId: goal.id, mode: saved.mode, conceptId: saved.conceptId, reviews: [] });
      return;
    }
    this.showScreen('welcome');
    this.renderDeckStats();
  },

  leaveLearnSession() {
    const session = this._learnSession;
    if (session?.mode === 'test' && !session.finished && session.steps.some(step => step.chosen !== undefined)
        && !window.confirm('Leave this test? It will not be marked.')) return;
    const goalId = session?.goalId;
    this._learnSession = null;
    this._rememberLearnSession(null);
    this._sessionXp = 0;
    if (goalId && this._learnGoal(goalId)) { this.openLearnGoal(goalId); return; }
    this.showScreen('welcome');
    this.renderDeckStats();
  },

  renderLearnSession() {
    const el = document.getElementById('learn-session-content');
    const session = this._learnSession;
    if (!el || !session) return;
    const step = session.steps[session.index];
    const total = session.steps.length;
    const counter = document.getElementById('learn-session-counter');
    if (counter) counter.textContent = session.ready && step ? `${session.index + 1} / ${total}` : '';
    const bar = document.getElementById('learn-session-bar');
    if (bar) bar.style.width = `${session.ready && total ? Math.round(100 * session.index / total) : 0}%`;
    if (session.error) {
      el.innerHTML = `<h1 tabindex="-1">${this._escapeHtml(session.title)}</h1><div class="learn-panel" role="alert"><p>${this._learnErrorHtml(session.error)}</p>
        <div class="learn-actions">${this._learnErrorActions(session.error, 'retryLearnSession')}</div></div>`;
    } else if (!session.ready) {
      el.innerHTML = `<h1 tabindex="-1">${this._escapeHtml(session.title)}</h1><div class="learn-panel" role="status"><p><strong>Preparing your ${session.mode === 'test' ? 'test' : 'lesson'}…</strong></p>
        <p>A lesson nobody has opened yet can take up to a minute and a half to write.</p>
        <div class="learn-loading" aria-hidden="true"><span></span></div></div>`;
    } else if (!step) {
      el.innerHTML = this._learnSummaryHtml(session);
    } else if (step.type === 'teach') {
      el.innerHTML = this._learnTeachHtml(session, step);
    } else {
      this._renderLearnQuestion(el, session, step);
    }
    const heading = el.querySelector?.('h1');
    heading?.focus?.({ preventScroll: true });
    window.scrollTo?.(0, 0);
  },

  _learnTeachHtml(session, step) {
    const lesson = session.lessons[step.conceptId];
    const section = lesson.sections.find(item => item.objective === step.objective);
    const first = session.steps.findIndex(item => item.type === 'teach') === session.index;
    return `<span class="eyebrow">${this._escapeHtml(lesson.title)}</span>
      <h1 tabindex="-1">${this._escapeHtml(section.heading)}</h1>
      ${first ? `<p class="learn-intro">${this._escapeHtml(lesson.intro)}</p>` : ''}
      <div class="learn-body">${this._learnParagraphs(section.body)}</div>
      <aside class="learn-example"><strong>Example</strong>${this._learnParagraphs(section.example)}</aside>
      <div class="learn-actions">
        <button type="button" class="btn btn-primary" onclick="APP.nextLearnStep()">${session.mode === 'read' ? 'Next' : 'Got it, test me'} →</button>
        <button type="button" class="btn btn-sm btn-outline" onclick="APP.reportLearnContent()">Report a mistake</button>
      </div>`;
  },

  _renderLearnQuestion(el, session, step) {
    const lesson = session.lessons[step.conceptId];
    const entry = this._learning().concepts[step.conceptId];
    // Re-rendering a step (for example after a sync) must not change it.
    if (!step.question) {
      step.question = step.card ? this._cardQuestion(step.card)
        : pickQuestion(lesson, step.objective, entry?.results[step.objective]?.asked);
      step.options = shuffledOptions(step.question.options.map((text, index) => ({ text, index })), this._optionRng);
    }
    const { question, options, chosen } = step;
    if (step.mode === 'test') { el.innerHTML = this._learnTestQuestionHtml(session, step); return; }
    if (step.mode === 'review' && !step.revealed && chosen === undefined) {
      el.innerHTML = `<span class="eyebrow">Revision · Recall</span>
        <h1 class="learn-question" tabindex="-1">${this._escapeHtml(question.prompt)}</h1>
        <label for="learn-recall">Write your answer and explain why. Compare it with the explanation afterwards. Only your choice is scored.</label>
        <textarea id="learn-recall" rows="4" maxlength="1500" style="width:100%;font:inherit" oninput="APP._saveRecall(this.value)">${this._escapeHtml(step.recall || '')}</textarea>
        <div class="learn-actions"><button type="button" class="btn btn-primary" onclick="APP._showChoices()">Show choices</button></div>`;
      return;
    }
    const answered = chosen !== undefined;
    const correct = chosen === question.correct;
    const optionHtml = options.map(({ text, index }, position) => {
      const mark = !answered ? '' : index === question.correct ? ' correct' : index === chosen ? ' incorrect' : '';
      return `<button type="button" class="learn-option${mark}"${answered ? ' disabled' : ''} onclick="APP.answerLearnQuestion(${index})"><span class="option-letter">${position + 1}</span><span class="option-content"><span class="option-text">${this._escapeHtml(text)}</span></span></button>`;
    }).join('');
    const section = lesson.sections.find(item => item.objective === step.objective);
    const feedback = !answered ? '' : `<div class="feedback ${correct ? 'correct' : 'incorrect'} learn-feedback" role="status">
        <strong>${correct ? '✓ Right' : chosen === -1 ? 'Now you know' : '✗ Not quite'}</strong>
        <p>${this._escapeHtml(question.explanation)}</p>
        ${correct || step.mode === 'check' ? '' : `<details><summary>Read this part again: ${this._escapeHtml(section.heading)}</summary>${this._learnParagraphs(section.body)}${this._learnParagraphs(section.example)}</details>`}
      </div>`;
    el.innerHTML = `<span class="eyebrow">${LEARN_MODE_LABELS[step.mode]} · ${this._escapeHtml(lesson.title)}</span>
      <h1 class="learn-question" tabindex="-1">${this._escapeHtml(question.prompt)}</h1>
      ${step.recall ? `<p>Your explanation · ${this._escapeHtml(step.recall)}</p>` : ''}
      <div class="learn-options">${optionHtml}</div>
      ${feedback}
      <div class="learn-actions">${answered
        ? '<button type="button" id="learn-next-btn" class="btn btn-primary" onclick="APP.nextLearnStep()">Next →</button><button type="button" class="btn btn-sm btn-outline" onclick="APP.reportLearnContent()">Report a mistake</button>'
        : '<button type="button" class="btn btn-sm btn-outline" onclick="APP.answerLearnQuestion(-1)">I don’t know yet</button>'}</div>`;
  },

  _saveRecall(value) {
    const session = this._learnSession;
    session.steps[session.index].recall = value;
  },

  _showChoices() {
    const session = this._learnSession;
    const step = session.steps[session.index];
    step.revealed = true;
    this._renderLearnQuestion(document.getElementById('learn-session-content'), session, step);
    document.querySelector('.learn-question')?.focus();
  },

  /* A practice card in the shape of a lesson question. */
  _cardQuestion(card) {
    return {
      id: card.id,
      prompt: card.scenario,
      options: card.options.map(option => option.label),
      correct: card.options.findIndex(option => option.id === card.correct),
      explanation: card.explanation
    };
  },

  /* A test question says nothing about the answer. It can be changed until the
     learner goes on, and the whole test is marked at the end. The topic is not
     named, because recognizing it is part of knowing it. */
  _learnTestQuestionHtml(session, { question, options, chosen }) {
    const option = (index, mark, text) => `<button type="button" class="learn-option${chosen === index ? ' selected' : ''}" aria-pressed="${chosen === index}" onclick="APP.answerLearnQuestion(${index})"><span class="option-letter">${mark}</span><span class="option-content"><span class="option-text">${text}</span></span></button>`;
    return `<span class="eyebrow">${LEARN_MODE_LABELS.test}</span>
      <h1 class="learn-question" tabindex="-1">${this._escapeHtml(question.prompt)}</h1>
      <div class="learn-options">${options.map(({ text, index }, position) => option(index, position + 1, this._escapeHtml(text))).join('')}${option(-1, '?', 'I don’t know')}</div>
      <div class="learn-actions"><button type="button" id="learn-next-btn" class="btn btn-primary" onclick="APP.nextLearnStep()"${chosen === undefined ? ' disabled' : ''}>${session.index === session.steps.length - 1 ? 'Finish and mark' : 'Next →'}</button></div>`;
  },

  /* `choice` is the option's index in the lesson, or -1 for "I don't know". */
  answerLearnQuestion(choice) {
    const session = this._learnSession;
    const step = session?.steps[session.index];
    if (!step?.question) return;
    if (step.mode === 'test') {
      step.chosen = choice;
      this._renderLearnQuestion(document.getElementById('learn-session-content'), session, step);
      document.getElementById('learn-next-btn')?.focus?.({ preventScroll: true });
      return;
    }
    if (step.chosen !== undefined) return;
    if (this._freeQuestionsRemaining() <= 0) { this._stopAtDailyLimit(session); return; }
    if (!this._learning().concepts[step.conceptId]) { this.leaveLearnSession(); return; }
    step.chosen = choice;
    const { correct, result } = this._recordLearnAnswer(session, step);
    // Keep asking, with other questions between, until the objective passes.
    const key = `${step.conceptId}:${step.objective}`;
    const askedAgain = session.steps.slice(session.index + 1).some(item =>
      item.type === 'question' && item.conceptId === step.conceptId && item.objective === step.objective);
    if (step.mode !== 'check' && !isObjectivePassed(result) && !askedAgain
        && (session.retries[key] || 0) < MASTERY.MAX_RETRIES) {
      session.retries[key] = (session.retries[key] || 0) + 1;
      session.steps.splice(Math.min(session.index + 3, session.steps.length), 0, {
        type: 'question', conceptId: step.conceptId, objective: step.objective, mode: 'retry'
      });
    }
    this._fx('haptic', correct ? 15 : [30, 40, 30]);
    this.saveProfile();
    const scroll = window.scrollY;
    this._renderLearnQuestion(document.getElementById('learn-session-content'), session, step);
    window.scrollTo?.(0, scroll);
    const next = document.getElementById('learn-next-btn');
    next?.focus?.({ preventScroll: true });
    next?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  },

  /* Count one answer: the skill's record, the daily total, XP and quests. */
  _recordLearnAnswer(session, step) {
    const { conceptId, objective, question, mode } = step;
    const entry = this._learning().concepts[conceptId];
    const correct = step.chosen === question.correct;
    const wasLearned = entry.results.every(isObjectivePassed);
    const result = recordObjectiveAnswer(entry, objective, { correct, questionId: question.id, check: mode === 'check' });
    this._countLearnAnswer(session, { conceptId, objective, correct },
      `learn:${conceptId}:${objective}:${result.right + result.wrong}`, mode === 'review' || mode === 'test' ? 2 : 1);
    if (!wasLearned && entry.results.every(isObjectivePassed)) this._gameQuest('conceptLearned');
    this._checkAchievements();
    return { correct, result };
  },

  /* What every answer in a session counts toward, whatever was asked. */
  _countLearnAnswer(session, answer, awardKey, difficulty) {
    session.answers.push(answer);
    this._recordStudyDay();
    this._gameAward(awardKey, { type: 'answer', correct: answer.correct, difficulty });
    session.combo = answer.correct ? session.combo + 1 : 0;
    if (answer.correct) this._gameQuest('correct');
    if (session.combo === 3) this._gameQuest('combo3');
  },

  /* Count a practice card answered in a test. A miss brings it back for
     revision and as a rematch. A right answer moves its schedule only if it was
     due, as for a lesson's skill. */
  _recordTestCard(session, { card, conceptId, chosen, question }) {
    const correct = chosen === question.correct;
    const early = correct && this.getCardReview(card.id).nextReviewAt > Date.now();
    const review = this._recordCardAnswer(card, correct, { grade: correct ? MASTERY.GRADE : 0, early });
    const game = this._game();
    if (game) {
      if (!correct) addRematch(game, card);
      else resolveRematch(game, card.id);
      if (correct && !early && !isPlainCard(card)) {
        game.correctByTopic[card.topic] = (game.correctByTopic[card.topic] || 0) + 1;
        this._gameRefreshStars(card.topic);
      }
    }
    this._countLearnAnswer(session, { conceptId, card, correct }, `answer:${card.id}:${review.timesReviewed}`, card.difficulty);
    this._checkAchievements();
  },

  /* Mark a finished test. A missed skill reopens its lesson; a right answer
     counts as a spaced recall only if the skill was due. */
  _markTest(session) {
    for (const step of session.steps) {
      if (step.card) this._recordTestCard(session, step);
      else if (this._learning().concepts[step.conceptId]) this._recordLearnAnswer(session, step);
    }
    if (!session.answers.length) return;
    session.previousTest = recordTest(this._learning(), {
      goalId: session.goalId, right: session.answers.filter(answer => answer.correct).length, total: session.answers.length
    });
  },

  nextLearnStep() {
    const session = this._learnSession;
    if (!session?.ready) return;
    const step = session.steps[session.index];
    if (step?.type === 'question' && step.chosen === undefined) return;
    session.index++;
    if (session.index >= session.steps.length && !session.finished) this._finishLearnSession(session);
    this.renderLearnSession();
  },

  _finishLearnSession(session) {
    session.finished = true;
    if (session.mode === 'test') this._markTest(session);
    this._rememberLearnSession(null);
    if (session.answers.length) {
      this._gameQuest('session');
      const goal = session.goalId ? this._learnGoal(session.goalId) : null;
      const kind = session.mode === 'test' ? 'test' : 'revision';
      this._saveSession(session.answers.length, session.answers.filter(answer => answer.correct).length, [],
        goal && session.conceptId ? `${session.title} (${goal.title})` : goal ? `${goal.title} ${kind}` : session.title);
    }
    session.newlyMastered = [];
    for (const goal of this._learning().goals) {
      if (goal.masteredAt || this._learnStep(goal).type !== 'done') continue;
      goal.masteredAt = Date.now();
      session.newlyMastered.push(goal);
      this._fx('confetti', { count: 60 });
    }
    session.xp = this._sessionXp || 0;
    this._sessionXp = 0;
    this.saveProfile();
  },

  /* The skills missed at least once in a session, in the order they came up. */
  _slippedIdeas(session) {
    const { concepts } = this._learning();
    return [...new Set(session.answers.filter(answer => !answer.correct)
      .map(({ conceptId, objective }) => `${concepts[conceptId].title}: ${concepts[conceptId].objectives[objective]}`))];
  },

  _learnMasteredHtml(goal) {
    return `<p class="learn-mastered">🏆 You mastered ${this._escapeHtml(this._learnTitle(goal))}: every skill, recalled again over time.</p>`;
  },

  /* The score, how each concept did, and every answer explained. */
  _learnTestSummaryHtml(session) {
    const { concepts, goals } = this._learning();
    const right = session.answers.filter(answer => answer.correct).length;
    const score = { right, total: session.answers.length };
    const previous = session.previousTest;
    const byConcept = new Map();
    for (const { conceptId, card, correct } of session.answers) {
      const tally = byConcept.get(conceptId)
        || { title: card ? this._cardTopicLabel(card) : concepts[conceptId].title, right: 0, total: 0 };
      byConcept.set(conceptId, { ...tally, right: tally.right + correct, total: tally.total + 1 });
    }
    const rows = [...byConcept.values()].sort((a, b) => a.right / a.total - b.right / b.total)
      .map(tally => `<li>${tally.right === tally.total ? '✓' : '✗'} ${this._escapeHtml(tally.title)}: ${tally.right} of ${tally.total}</li>`).join('');
    const answers = session.steps.map(({ question, chosen, card }, index) => {
      const correct = chosen === question.correct;
      // System design explanations call the options by their letters.
      const own = card && isPlainCard(card);
      const letter = option => card && !own ? `${card.options[option].id}. ` : '';
      const others = card && !own ? question.options.map((_, option) => option)
        .filter(option => option !== chosen && option !== question.correct) : [];
      return `<li class="learn-feedback ${correct ? 'correct' : 'incorrect'}">
        <strong>${this._escapeHtml(question.prompt)}</strong>
        <p>${correct ? '✓' : '✗'} You said: ${chosen === -1 ? 'I don’t know' : this._escapeHtml(letter(chosen) + question.options[chosen])}</p>
        ${correct ? '' : `<p>Right answer: ${this._escapeHtml(letter(question.correct) + question.options[question.correct])}</p>`}
        ${others.length ? `<p>Other options:</p><ul class="learn-plain-list">${others.map(option => `<li>${this._escapeHtml(letter(option) + question.options[option])}</li>`).join('')}</ul>` : ''}
        <p>${this._escapeHtml(question.explanation)}</p>
        ${own ? '' : `<button type="button" class="link-btn" onclick="APP.reportLearnContent(${index})">Report a mistake<span class="sr-only"> in question ${index + 1}</span></button>`}
      </li>`;
    }).join('');
    // Send the learner back to the first concept that slipped, and to the cards.
    const missed = session.answers.find(answer => !answer.correct && !answer.card)?.conceptId;
    const missedCards = this._missedTestCards(session).length;
    const goal = missed && goals.find(item => item.concepts.some(concept => concept.id === missed));
    const firmUp = [
      goal && [`APP.startLearnConcept('${this._escapeHtml(goal.id)}','${this._escapeHtml(missed)}')`, `Firm up ${this._escapeHtml(concepts[missed].title)}`],
      missedCards && ['APP.practiceMissedCards()', missedCards === 1 ? 'Practice the card you missed' : `Practice the ${missedCards} cards you missed`]
    ].filter(Boolean);
    const next = firmUp.length
      ? firmUp.map(([action, label], index) => `<button type="button" class="btn btn-${index ? 'outline' : 'primary'}" onclick="${action}">▶ ${label}</button>`).join(' ')
      : `<button type="button" class="btn btn-primary" onclick="APP.play()">▶ ${this._escapeHtml(this._nextUp().label)}</button>`;
    return `<h1 tabindex="-1">You scored ${this._testPercent(score)}%</h1>
      <p>${right} of ${score.total} right · +${session.xp || 0} XP${previous ? ` · last time ${this._testPercent(previous)}%` : ''}</p>
      <p>${right === score.total ? 'Everything you were asked, you knew.' : `What you missed goes back into ${missed && missedCards ? 'your lessons and revision' : missedCards ? 'your revision' : 'your lessons'}.`}</p>
      <div class="learn-panel"><h2>By concept</h2><ul class="learn-test-concepts">${rows}</ul></div>
      <details class="learn-test-answers"><summary>See every answer</summary><ol>${answers}</ol></details>
      <div class="learn-actions">${next}
        <button type="button" class="btn btn-outline" onclick="APP.leaveLearnSession()">${session.goalId ? 'See the path' : 'Dashboard'}</button></div>`;
  },

  _missedTestCards(session) {
    return session.answers.filter(answer => answer.card && !answer.correct).map(answer => answer.card);
  },

  /* Go through the cards a test caught, with hints and diagrams again. */
  practiceMissedCards() {
    const session = this._learnSession;
    if (!session) return false;
    if (this._freeQuestionsRemaining() <= 0) { this._stopAtDailyLimit(session); return false; }
    const cards = this._missedTestCards(session)
      .slice(0, this._freeQuestionsRemaining())
      .map(card => ({ ...card, review: true, retry: true }));
    if (!cards.length) return false;
    this._beginSessionPreparation();
    this._startPreparedSession(cards);
    return true;
  },

  _learnSummaryHtml(session) {
    if (session.mode === 'test' && session.answers.length) {
      return (session.newlyMastered || []).map(item => this._learnMasteredHtml(item)).join('') + this._learnTestSummaryHtml(session);
    }
    const goal = session.goalId ? this._learnGoal(session.goalId) : null;
    const lesson = session.lessons[session.conceptId];
    const entry = session.conceptId ? this._learning().concepts[session.conceptId] : null;
    const right = session.answers.filter(answer => answer.correct).length;
    const pending = entry ? pendingObjectives(entry) : [];
    const goalId = this._escapeHtml(session.goalId || '');
    const conceptId = this._escapeHtml(session.conceptId || '');
    let heading = 'Revision done';
    let next = goal ? this._learnActionHtml(goal) : '';
    if (session.mode === 'read') {
      heading = 'End of the lesson';
    } else if (session.mode === 'check') {
      heading = pending.length ? 'Some of this is new to you' : 'You already know this';
      if (pending.length) {
        next = `<button type="button" class="btn btn-primary" onclick="APP.startLearnConcept('${goalId}','${conceptId}')">▶ Teach me the ${pending.length} I missed</button>`;
      }
    } else if (session.mode === 'learn') {
      heading = pending.length ? 'Almost there' : `${session.steps.some(item => item.type === 'teach') ? 'You learned' : 'Firmed up'}: ${session.title}`;
    }
    // A revision across goals has no path to return to, so offer what is next.
    if (!goal) next = `<button type="button" class="btn btn-primary" onclick="APP.play()">▶ ${this._escapeHtml(this._nextUp().label)}</button>`;
    const slipped = session.mode === 'review' ? this._slippedIdeas(session) : [];
    const returns = session.mode === 'learn' && entry && !pending.length
      ? `<p>It comes back for revision ${this._learnWhen(Math.min(...entry.results.map(result => result.nextReviewAt)))}.</p>` : '';
    const recap = lesson && (session.mode === 'learn' || session.mode === 'read')
      ? `<div class="learn-panel"><h2>Remember this</h2><p>${this._escapeHtml(lesson.recap)}</p>
         ${lesson.misconceptions.length ? `<h2>Easy to get wrong</h2><ul class="learn-plain-list">${lesson.misconceptions.map(item => `<li>${this._escapeHtml(item)}</li>`).join('')}</ul>` : ''}</div>`
      : '';
    return `<h1 tabindex="-1">${this._escapeHtml(heading)}</h1>
      ${(session.newlyMastered || []).map(item => this._learnMasteredHtml(item)).join('')}
      ${session.answers.length ? `<p>${right} of ${session.answers.length} right · +${session.xp || 0} XP</p>` : ''}
      ${returns}
      ${slipped.length ? `<div class="learn-panel"><h2>Worth another look</h2><ul class="learn-plain-list">${slipped.map(text => `<li>${this._escapeHtml(text)}</li>`).join('')}</ul></div>` : ''}
      ${pending.length && session.mode !== 'read' ? `<div class="learn-panel"><h2>Still to firm up</h2><ul class="learn-plain-list">${pending.map(index => `<li>${this._escapeHtml(entry.objectives[index])}</li>`).join('')}</ul></div>` : ''}
      ${recap}
      <div class="learn-actions">${next}
        <button type="button" class="btn btn-outline" onclick="APP.leaveLearnSession()">${goal ? 'See the path' : 'Dashboard'}</button></div>`;
  },

  reportLearnContent(index = this._learnSession?.index) {
    const session = this._learnSession;
    const step = session?.steps[index];
    if (!step) return;
    if (step.card) { this.reportExplanation(step.card); return; }
    const lesson = session.lessons[step.conceptId];
    const source = this._learning().concepts[step.conceptId]?.goalId || session.goalId;
    this.openFeedbackModal();
    document.getElementById('feedback-category').value = 'content';
    document.getElementById('feedback-title').value = `Lesson concern: ${lesson.title}`.slice(0, 120);
    document.getElementById('feedback-text').value = `Lesson: ${source} / ${step.conceptId} / part ${step.objective + 1}\n${step.question ? `Question: ${step.question.prompt}\n` : ''}\nWhat seems incorrect, and why?\n`;
    document.getElementById('feedback-text').focus();
  }
});

/* 1-4 pick an option on a lesson question. Enter follows the focused button, or
   goes on from a lesson page. */
document.addEventListener('keydown', event => {
  if (document.getElementById('feedback-modal')?.classList.contains('hidden') === false) return;
  if (APP._currentRoute() !== 'learn-session' || event.ctrlKey || event.metaKey || event.altKey) return;
  if (/^(input|textarea|select)$/i.test(event.target?.tagName || '')) return;
  const session = APP._learnSession;
  const step = session?.steps[session.index];
  if (step?.mode === 'review' && !step.revealed) return;
  const option = step?.options?.[Number(event.key) - 1];
  if (option && (step.chosen === undefined || step.mode === 'test')) APP.answerLearnQuestion(option.index);
  // The heading has the focus while a lesson page is read, so Enter turns it.
  if (event.key === 'Enter' && step?.type === 'teach' && !event.target?.closest?.('button, a, summary')) {
    event.preventDefault();
    APP.nextLearnStep();
  }
});
