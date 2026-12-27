import { clean, fields } from "../rules/answer";
import { samplePrompt } from "../rules/prompt";
import type { Sample, VoiceRule } from "../rules/types";
import { askClaude, codeOf, CodedError, explain } from "./claude";
import { button, byId, h, newestFirst, row, say, soft, status } from "./dom";
import { now, openHabits, remove, saved, setDoc } from "./store";

const ANY_THOUGHT = "I keep putting off the small repairs.";
/** With these, asking again wouldn't help, so the rule can be kept without. */
const CANT_ASK = ["not_granted", "sampling_disabled"];

/** Samples made in this visit, or null where Claude can't be asked. */
const samples = new Map<string, Sample | null>();
let shownKey = "";

const sampleOf = (rule: VoiceRule): Sample | null | undefined =>
  rule.sample ?? samples.get(rule.id);

/** The rules that wait for a yes: from edits first, then from old posts. */
function openRules(): VoiceRule[] {
  const proposed = saved.proposed?.rules ?? [];
  return [...openHabits(), ...proposed.filter((rule) => !rule.answer)];
}

export function renderVoiceRules(isBusy: () => boolean): void {
  const open = openRules();
  const key = JSON.stringify(
    open.map((rule) => [rule.id, sampleOf(rule) === undefined, sampleOf(rule)]),
  );
  if (key === shownKey) return;
  shownKey = key;
  const cards = open.map((rule) => ruleCard(rule, isBusy));
  byId("proposed").replaceChildren(
    ...(cards.length
      ? [
          h("h3", {}, "Is this you?"),
          h("p", {}, "A rule goes in the file only when you keep it."),
          ...cards,
        ]
      : []),
  );
}

function ruleCard(rule: VoiceRule, isBusy: () => boolean): HTMLElement {
  const out = status();
  const sample = sampleOf(rule);
  const answer = (keep: boolean) => () => answerRule(rule, keep, isBusy);

  async function showSample(): Promise<void> {
    out.textContent = "Claude is writing it both ways.";
    try {
      samples.set(rule.id, await writeSample(rule));
    } catch (error) {
      if (!CANT_ASK.includes(codeOf(error))) {
        out.textContent = explain(error);
        return;
      }
      samples.set(rule.id, null);
    }
    renderVoiceRules(isBusy);
  }

  return h(
    "div",
    { class: "card" },
    ...ruleWords(rule),
    ...sampleWords(sample),
    row(
      sample === undefined
        ? button("Show me a sample", showSample)
        : button("Keep it", answer(true)),
      button("Leave it out", answer(false), { class: "alt" }),
    ),
    out,
  );
}

function ruleWords({ ask, rule, why }: VoiceRule): (HTMLElement | null)[] {
  return [
    h("p", {}, h("b", {}, ask ?? rule)),
    ask ? h("p", {}, `The rule would be: ${rule}`) : null,
    why ? soft(why) : null,
  ];
}

function sampleWords(sample: Sample | null | undefined): HTMLElement[] {
  if (sample === undefined) return [];
  if (sample === null) {
    return [
      soft(
        "This page can't ask Claude for a sample. You can still decide, or ask for one in the chat.",
      ),
    ];
  }
  return [
    h("p", { class: "kind" }, "Without it"),
    h("p", { class: "text" }, sample.without),
    h("p", { class: "kind" }, "With it"),
    h("p", { class: "text" }, sample.with),
  ];
}

async function writeSample(rule: VoiceRule): Promise<Sample> {
  const latest = newestFirst(saved.thoughts.values())[0];
  const answer = fields(
    await askClaude(
      samplePrompt(
        saved.voice?.text ?? "",
        rule.rule,
        latest?.text ?? ANY_THOUGHT,
      ),
    ),
  );
  const sample = {
    with: clean(answer.with),
    without: clean(answer.without),
  };
  if (!sample.with || !sample.without) throw new CodedError("invalid_json");
  return sample;
}

async function answerRule(
  rule: VoiceRule,
  keep: boolean,
  isBusy: () => boolean,
): Promise<void> {
  if (isBusy()) {
    say("voice-say", "Save the file first, then answer this one.");
    byId("voice-text").focus();
    return;
  }
  try {
    if (keep) await addToFile(rule.rule);
    if (rule.edits) await closeHabit(rule.id, rule.edits, keep);
    else await closeProposed(rule.id, keep);
    say("voice-say", keep ? "Added to the file." : "Left out.");
  } catch {
    say("voice-say", "That didn't save. Try again.");
  }
}

function addToFile(rule: string): Promise<unknown> {
  const file = saved.voice ? `${saved.voice.text.trimEnd()}\n` : "";
  return setDoc("voice/main", { text: `${file}- ${rule}\n`, at: now() });
}

const answerWord = (keep: boolean): string => (keep ? "keep" : "no");

/** Notes the answer, and lets both versions of each edit go. */
async function closeHabit(
  id: string,
  edits: string[],
  keep: boolean,
): Promise<void> {
  const answer = { answer: answerWord(keep), at: now() };
  const answers = { ...saved.learned?.answers, [id]: answer };
  await setDoc("voice/learned", { answers });
  saved.learned = { answers };
  await Promise.all(edits.map((edit) => remove(`edits/${edit}`)));
}

async function closeProposed(id: string, keep: boolean): Promise<void> {
  const rules = saved.proposed?.rules ?? [];
  await setDoc("voice/proposed", {
    rules: rules.map((rule) =>
      rule.id === id ? { ...rule, answer: answerWord(keep) } : rule,
    ),
  });
}
