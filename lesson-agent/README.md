# Lesson agent and lesson evals

Two background tools for Decked's learning paths. Neither is part of the live site, which never calls them.

- **Evals** measure whether lessons teach well and whether their answer keys are right, for Decked's live generator and for the agent.
- **The agent** writes the missing lessons of a path in the library and opens a pull request with them.

Status: in the saved live run of 2026-12-30 every answer key was confirmed, for Decked's generator and for the agent. The agent does not beat the generator, so it refuses to write, and publishing is off.

Both are Python on [Tern](https://github.com/vinitasher/tern) (a private repository) and call Decked's own prompts and validation through [`scripts/lesson-tools.mjs`](../scripts/lesson-tools.mjs), so there is no second copy of either.

## Quick start

You need Node 22+, [uv](https://docs.astral.sh/uv/) and read access to the Tern repository. No AI key is needed.

```sh
cd lesson-agent
uv sync
uv run pytest -q                                       # the whole agent, with scripted models
uv run tern-eval --config evals/evals.yaml check       # prints: ok: 5 datasets, target 'tern'
uv run decked-lessons build-cases --check              # prints: case files are up to date
```

## How a lesson is written

```mermaid
flowchart TB
    plan["Path from Decked's library"] --> write["Write the lesson<br/>OpenAI model, Decked's prompt"]
    write --> valid{"Passes Decked's validation?"}
    valid -- "no, up to 3 drafts" --> write
    valid -- yes --> solve["Solve every question without the key<br/>DeepSeek model with a calculator"]
    solve --> agree{"Same answers?"}
    agree -- "no, up to 2 repairs" --> repair["Rewrite only the disputed questions"] --> solve
    agree -- "still no" --> aside["Set the question aside in disputed/"]
    agree -- yes --> pr["Pull request for review"]
    pr --> publish["After merging: add to the shared library"]
```

- A question ships only after a model from another company, which never saw the key, reached the same answer.
- A question that stays disputed is left out. If that leaves an objective with fewer than two questions, there is no lesson, and the concept is skipped until its file in `disputed/` is removed.
- Each finished lesson is saved at once. A stopped run continues with the next one.
- Before each model call the agent checks that the most it could cost still fits under the run's cap.
- Facts in the lesson text are not checked. That is what the review is for.

## The evals

| Dataset | Cases | Question it answers |
|---|---|---|
| `answers-decked` | 30 | How well does Decked's live answer check find wrong keys? |
| `answers-second-model` | 30 | The same check by another company's model |
| `answers-second-model-calculator` | 30 | The same, with a calculator. The agent uses this one |
| `lessons-decked` | 32 | How good are lessons from Decked's live generator? |
| `lessons-agent` | 32 | How good are the agent's? |

The answer cases are the 156 questions of the three ready-made paths. Each question appears twice, once with its right key and once with a wrong one. Altered keys are easier to catch than real mistakes, because the model that made a real mistake may repeat it, so real ones are scored separately.

The lesson cases are 32 concepts from eight fixed paths in `evals/plans`. A third company's model (Kimi) solves every finished lesson, so neither generator marks its own work.

A run passes when:

- the agent's answer check catches at least 90% of altered keys and keeps at least 95% of good questions
- the agent ends with a lesson for at least 95% of concepts
- the third model agrees with every key in the agent's lessons
- in at least 95% of the questions from either generator, the right option does not stand out as much longer or shorter than the wrong ones
- the share of lessons that needed no rewrite falls at most 10 points below the committed run

The `teaching` judge scores clarity. It stays report-only until it agrees with human labels, so a live run leaves it out unless you ask for it. In the run of 2026-12-29 it took $0.21 of $1.24. The third model's check of the keys took $0.76, and stays on because it decides whether a run passes.

A second optional judge compares lessons side by side: the last saved run with the new one, and Decked's generator with the agent. It reads at most 8 pairs per comparison, picks the better lesson of each, and stops at $0.50. It never decides whether a run passes.

Each report also shows what one passing lesson cost its writer.

### On a pull request

[`lesson-evals.yml`](../.github/workflows/lesson-evals.yml) runs when lesson code changes. It costs nothing: it runs the tests and scores the saved outputs of the last live run again. It fails when the lesson code changed after that run.

To run the real models, add the label `live-evals` to an open pull request, or choose "Run workflow" on the [Lesson evals](https://github.com/vinitasher/decked/actions/workflows/lesson-evals.yml) page. Tick the judges you want there, or add the labels `teaching-judge` and `side-by-side` to the pull request before `live-evals`. A full run without them costs roughly $1 at list prices. It draws on the same OpenCode Go allowance as the live site, and some models use that up several times faster than their list price: the run prints the factor for each model. Go stops answering for the rest of a five-hour window once 20% of the monthly allowance is used in it, so run a few datasets at a time if the plan is small. One dataset run cannot pass $4, and `evals/spend.jsonl` keeps all recorded live runs under $25. When it finishes, it commits its outputs to the branch. A run on `main` only keeps them as the `live-evals` artifact, to be downloaded into `lesson-agent/evals/` and committed. A run whose outputs are never committed is not counted in the $25.

### Settling a dispute

A disputed key counts as wrong until a person decides. Take its id from the report and add it to `evals/settled.json`: `{"3f2a…": "right"}` if the marked answer was right after all, or `"wrong"`.

### Adding a real mistake

Save the lesson as `evals/mistakes/<name>.json`, with `lesson` holding the lesson and `wrong` the ids of its questions with a wrong key. Then run `uv run decked-lessons build-cases`.

## Writing lessons

1. Open the path once in Decked with Pro, so that its plan is in the library.
2. Run the [Write lessons](../.github/workflows/write-lessons.yml) workflow with the path's name. It writes up to three lessons for up to $1 unless you change that, and refuses to start until the agent beat Decked's generator in a saved live run.
3. Read the lessons in the pull request, then merge it. GitHub does not start other checks on a pull request opened by a workflow, so this workflow validates the lessons itself.

An existing plan never changes, because learners' progress refers to its concepts and objectives.

## Publishing

[`publish-lessons.yml`](../.github/workflows/publish-lessons.yml) adds merged lessons to the shared library. It never replaces a plan or lesson that is already there. To turn it on:

1. Give `WIKI_CACHE` its own `preview_id` in [`wrangler.toml`](../wrangler.toml). Today previews and production share one store, and the script refuses to publish until they don't.
2. Set the repository variable `LESSON_PUBLISH_ENABLED` to `true`.

## Settings on GitHub

| Name | Kind | Needed for |
|---|---|---|
| `TERN_REPO_TOKEN` | secret | Everything: a fine-grained token with read access to the Tern repository |
| `OPENCODE_API_KEY` | secret | Live evals and writing lessons |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | secrets | Publishing |
| Allow GitHub Actions to create pull requests | Settings, Actions, General | Writing lessons |
