// Everything that talks to the language model, which runs on this PC in Ollama.
// A small model corrects far more reliably when correcting is its only job, so
// each turn is two requests: the tutor's reply, then a check of the learner's
// sentence while the reply is being spoken.

import { LANGUAGES, LEVELS, NAME } from "./languages.js";
import { topicText } from "./course.js";
import { sameWords } from "./compare.js";
import { complicationAfter, ingredients } from "./encounters.js";
import { asItself, notes } from "./memory.js";
import { FEELINGS } from "./stage.js";
import { helper, tr } from "./texts.js";

export const MODELS = {
  "gemma4:12b": { name: "Gemma 4 12B", note: "Better answers", size: "8 GB" },
  "gemma4:e4b": { name: "Gemma 4 E4B", note: "Faster, less precise", size: "7 GB" },
};

const text = { type: "string" };
const object = (properties) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const list = (items, maxItems) => ({ type: "array", items, maxItems });

// `reply` comes first so it can be spoken while the rest is still arriving. The question
// has a field of its own, because the model at times wrote it only in the translation. `feeling`
// follows at once, so that the face changes while the first sentence is being spoken.
const turnSchema = (chinese) =>
  object({
    reply: text,
    question: text,
    feeling: { type: "string", enum: FEELINGS },
    ...(chinese && { pinyin: text }),
    translation: text,
    hint: object({ text, ...(chinese && { pinyin: text }), meaning: text }),
    scene_done: { type: "boolean" },
  });

const checkSchema = (chinese) => object({ better: text, ...(chinese && { pinyin: text }), why: text });

const encounterSchema = object({ title: text, situation: text, role: text, goal: text, complication: text, new_goal: text });

const exercisesSchema = (chinese, field) => object({ exercises: { ...list(object({ [field]: text, answer: text, ...(chinese && { pinyin: text }) }), 4), minItems: 4 } });

const verdictSchema = (chinese) => object({ better: text, ...(chinese && { pinyin: text }), why: text, fits: { type: "boolean" } });

const phrasesSchema = (chinese, field) => object({ phrases: { ...list(object({ [field]: text, answer: text, ...(chinese && { pinyin: text }) }), 5), minItems: 5 } });

const recapSchema = (chinese, person, aim, self, told) =>
  object({
    summary: text,
    went_well: text,
    mistakes: list(object({ pattern: text, said: text, better: text }), 6),
    next_focus: text,
    cards: list(object({ front: text, ...(chinese && { pinyin: text }), back: text, example: text }), 6),
    ...((person || self) && { memory: text, ...(told && { told: text }) }),
    ...(self && { plans: list(text, 2), new_facts: list(text, 6), outdated: list({ type: "integer" }, 4) }),
    ...(aim && { reached: { type: "boolean" } }),
  });

const LEVEL_RULES = {
  A0: "Use only the most common words, in sentences of at most five words. Ask for one-word or two-word answers.",
  A1: "Use present tense and very common words: one short sentence plus one short question.",
  A2: "Use simple past and future and common words: at most two short sentences and a question.",
  B1: "Speak naturally but plainly, at most three sentences. Introduce one useful expression now and then.",
  B2: "Speak naturally, with idioms that a patient friend would use. Push for reasons and details.",
  C1: "Speak as you would to a native speaker. Challenge opinions, use register and nuance.",
};

const languageName = (id) => (id === "zh" ? "Mandarin Chinese" : LANGUAGES[id].name);

/**
 * The language in which the learner of `id` is helped: its name, the name of the fields that hold
 * it, and how it speaks to the learner. What it explains is shown to them as it is.
 */
const HELPERS = {
  en: { name: "English", field: "english", you: "you", speaker: "an English speaker" },
  it: { name: "Italian", field: "italian", you: 'the informal "tu"', speaker: "an Italian speaker", so: "in italiano", role: "un vicino timido con un cane" },
  fr: { name: "French", field: "french", you: 'the informal "tu"', speaker: "a French speaker", so: "en français", role: "un voisin timide avec un chien" },
  zh: { name: "simplified Chinese (简体中文)", field: "chinese", you: '"你"', speaker: "a Chinese speaker", so: "用简体中文", role: "一个牵着狗的害羞邻居" },
};
const help = (id) => HELPERS[helper(id)];
/** The same exercise or question, with the learner's language under the name that the app uses. */
const named = (id, { [help(id).field]: english, ...value }) => ({ english, ...value });

export function systemPrompt(id, profile, scene) {
  const l = LANGUAGES[id];
  const chinese = id === "zh";
  const lines = [
    `You are ${l.persona} You are helping one adult, ${help(id).speaker}, learn to speak ${languageName(id)}.`,
    `Always reply in ${languageName(id)}. Their level is ${profile.level} (${LEVELS[profile.level]}). ${LEVEL_RULES[profile.level]}`,
    asItself(scene)
      ? `Talk as yourself. The aim: ${scene.goal} scene_done is always false.`
      : `Play a scene set in ${l.place}. ${scene.situation ? `The learner was told: "${scene.situation}" Open the scene as that person would at that moment. ` : ""}You play ${scene.person ? `${scene.person.name}, ` : ""}${scene.role}. The learner's aim: ${scene.goal} scene_done is true only once they have achieved all of it.`,
    "The learner should do most of the talking. React to what they said, then ask one question. Never ask something they have already answered.",
    ...(asItself(scene) ? ["Talk like a friend, not like an interviewer. Pick up the one detail that is most worth it, and now and then say how it is for you or make a guess before you ask. Stay with what they tell you instead of changing the subject, and do not begin your replies alike. Avoid standard questions, such as what they did today or yesterday, or what their favourite is."] : []),
    `reply: what you say before your question. question: your one question, in ${languageName(id)}, which follows it at once; leave it empty only if the talk has come to an end. English belongs only in the translation and in the meaning of the hint. Both are read aloud, so write only spoken words: no emoji, markup, stage directions or lists.`,
    "If the learner makes a mistake, do not mention it. Someone else corrects them.",
    "Their words come from speech recognition, so ignore punctuation and capitals. If a message makes no sense, ask them to say it again.",
    "feeling: how you react to what the learner has just said, not to your own question. sad is sympathy with bad news, touched is for something kind or sweet, proud is for something they managed to do or say well, annoyed only suits a scene. Choose calm when nothing stands out.",
    `translation: reply and question in natural ${help(id).name}, sentence by sentence, and nothing else. hint: one short answer the learner could give to your question, as the learner would say it, with its ${help(id).name} meaning.`,
  ];
  if (scene.person?.met.length) lines.push(`You have met the learner before, and it matters now: ${memories(scene.person)} Show that you remember it, in your own words.`);
  if (scene.complication) lines.push("At some point a note in brackets tells you about a complication. Until then let the scene unfold calmly, do not hint at it, and keep scene_done false.");
  if (chinese) lines.push("Write Chinese in simplified characters. pinyin is the tone-marked pinyin of the text beside it; the first one is that of reply and question together.");
  if (profile.goal) lines.push(`Why they are learning: ${profile.goal}`);
  if (scene.topic) lines.push(`Lead the conversation to something they care about: ${topicText(scene.topic)}.`);
  else if (scene.id === "free" && profile.topics?.length) lines.push(`They are interested in: ${profile.topics.map(topicText).join(", ")}.`);
  if (scene.phrases) lines.push(`The learner has just learned these phrases: ${scene.phrases.join(" / ")} Ask questions to which they fit as answers, one after the other. Do not quote them.`);
  const focus = scene.practise ?? (scene.phrases ? "" : profile.focus);
  if (focus) lines.push(`Give them chances to practise this, without announcing it: ${focus}`);
  if (profile.memory && asItself(scene)) lines.push(...notes(profile.memory, id, profile.unwritten.filter((x) => x.self)));
  return lines.join("\n");
}

/** What somebody remembers of the last meetings. */
export const memories = (person) => person.met.slice(-3).map((m) => m.memory).join(" ");

/** The note that brings the complication into a scene. It follows the learner's words in their message. */
export const complicationNote = (scene) => `

(A note for you alone, not said by the learner: bring this in now, in your reply, as something that happens or that you say: ${scene.complication} React to the learner's words first if they need it. The learner must now also: ${scene.newGoal} From now on scene_done is true once they have dealt with this and the scene has come to an end.)`;

const checkPrompt = (id, said) => `Stop the conversation for a moment and act as a careful ${languageName(id)} teacher. The learner now says, as written down by speech recognition:

${said}

${checkRules(id)}`;

/** In a talk in one language the model easily goes on in it where it should explain. */
const explained = (id) => (helper(id) === "en" ? "in English" : `in ${help(id).name} (${help(id).so}), neither in ${languageName(id)} nor in English,`);

const checkRules = (id) => `better: the same sentence with real errors of grammar or word choice corrected, as a native speaker would say it, changing as little as possible. If a native speaker could say the sentence as it is, copy it exactly. Ignore punctuation, capitals and spelling, and do not change style.${id === "zh" ? "\npinyin: the tone-marked pinyin of better." : ""}
why: one short sentence ${explained(id)} that names the error and the rule, or empty if you changed nothing.`;

/** Reads a string field out of JSON that may still be arriving. */
export function partialField(json, field) {
  const start = json.match(new RegExp(`"${field}"\\s*:\\s*"`));
  if (!start) return null;
  const rest = json.slice(start.index + start[0].length);
  const body = rest.match(/^(?:[^"\\]|\\u[0-9a-fA-F]{4}|\\[^u])*/)[0];
  return { value: JSON.parse(`"${body}"`), complete: rest[body.length] === '"' };
}

export class TutorError extends Error {}

const HEADERS = { "content-type": "application/json", "x-orbish": "1" };

/** Sends a request to Ollama and yields each JSON line of the answer. */
async function* lines(path, body, signal) {
  let response;
  try {
    response = await fetch(path, { method: "POST", headers: HEADERS, body: JSON.stringify(body), signal });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new TutorError(tr`Orbish is no longer running. Close this window and start it again.`);
  }
  if (response.status === 502) throw new TutorError(tr`Ollama is not running. Start it, then try again.`);
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new TutorError(tr`The model could not answer: ${error ?? response.status}`);
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    rest += value ?? "";
    const parts = rest.split("\n");
    rest = parts.pop();
    for (const part of parts) {
      if (!part.trim()) continue;
      const line = JSON.parse(part);
      if (line.error) throw new TutorError(tr`It stopped: ${line.error}.`);
      yield line;
    }
    if (done) return;
  }
}

/** How fast the model wrote its last answer, in tokens a second. */
export let lastSpeed = null;

const CONTEXT = 8192;
const OPTIONS = { num_ctx: CONTEXT, temperature: 0.4, num_predict: 1200 };

async function ask({ model, messages, schema, signal, onText, temperature, length }) {
  let raw = "";
  let reason;
  for await (const line of lines("/api/chat", {
    model,
    messages,
    format: schema,
    think: false,
    keep_alive: "30m",
    options: { ...OPTIONS, ...(temperature !== undefined && { temperature }), ...(length && { num_predict: length }) },
  }, signal)) {
    raw += line.message?.content ?? "";
    if (line.done) {
      reason = line.done_reason;
      if (line.eval_duration) lastSpeed = line.eval_count / (line.eval_duration / 1e9);
    } else onText?.(raw);
  }
  if (reason !== "stop") throw new TutorError(tr`The answer was cut off. Try again.`);
  try {
    return JSON.parse(raw);
  } catch {
    throw new TutorError(tr`The model's answer was garbled. Try again.`);
  }
}

/** Drops the oldest exchanges in blocks, so the start stays the same for many turns. */
export function recent(messages) {
  const extra = messages.length - 41;
  return extra <= 0 ? messages : messages.slice(Math.ceil(extra / 20) * 20);
}

const withSystem = (system, messages) => [{ role: "system", content: system }, ...recent(messages)];

/** Ends after the first question mark, because the model at times adds the question in English. */
const oneQuestion = (text) => text.match(/^[^?？]*[?？]["'”’»)]*/)?.[0] ?? text;

/** What the tutor says, from the two fields it is written in. The question may have been put in both. */
const spoken = (reply, question) => joined(reply, oneQuestion(question));
const joined = (reply, question) => (!question.trim() || reply.toLowerCase().includes(question.trim().toLowerCase()) ? reply : reply.trim() ? reply.trimEnd() + (/\p{Script=Han}/u.test(reply) ? "" : " ") + question.trim() : question);

/** What the tutor says, out of JSON that may still be arriving. Null before the first word. */
export function partialReply(json) {
  const reply = partialField(json, "reply");
  if (!reply?.value) return null;
  const question = reply.complete ? partialField(json, "question") : null;
  return { value: spoken(reply.value, question?.value ?? ""), complete: Boolean(question?.complete) };
}

/** Answers the learner's last message. `translation` is empty if it does not match what is said: `translate` then makes another. */
export async function tutorTurn({ id, system, messages, ...options }) {
  const { reply, question, ...value } = await ask({ ...options, messages: withSystem(system, messages), schema: turnSchema(id === "zh") });
  const said = spoken(reply, question);
  return { ...value, reply: said, translation: matches(said, value.translation) ? value.translation : "" };
}

const sentences = (s) => s.match(/[^.!?。！？…]+(?:[.!?。！？…]+(?=[\s"'”’»)]|$|\p{Script=Han})["'”’»)]*|$|[.!?。！？…]+)/gu)?.filter((x) => /[\p{L}\p{N}]/u.test(x)).map((x) => x.trim()) ?? [];

/** Whether a translation has as many sentences as the original, and questions in the same places. */
export function matches(original, translation) {
  const kinds = (s) => sentences(s).map((x) => /[?？]/.test(x)).join();
  return kinds(original) === kinds(translation);
}

/** Translates what the tutor said, one sentence for each of its sentences, so that nothing can be added. `messages` end with the learner's. */
export async function translate({ id, system, messages, reply, ...options }) {
  const parts = sentences(reply);
  // The same beginning as the tutor turn, so the model has already read it.
  const asked = [...messages, { role: "assistant", content: reply }, {
    role: "user",
    content: `Stop the conversation for a moment. Translate what you have just said into natural ${help(id).name}, sentence by sentence, and add nothing:\n\n${parts.map((x, i) => `${i + 1}. ${x}`).join("\n")}`,
  }];
  const value = await ask({ ...options, messages: withSystem(system, asked), temperature: 0, schema: object({ [help(id).field]: { ...list(text, parts.length), minItems: parts.length } }) });
  return named(id, value).english.map((x) => x.trim()).join(helper(id) === "zh" ? "" : " ");
}

/** Corrects `said`, the learner's words in the last message. Resolves null when there was nothing to correct. */
export async function check({ id, system, messages, said, ...options }) {
  // The same beginning as the tutor turn, so the model has already read it.
  const asked = [...messages.slice(0, -1), { role: "user", content: checkPrompt(id, said) }];
  const value = await ask({ ...options, messages: withSystem(system, asked), schema: checkSchema(id === "zh"), temperature: 0 });
  return !value.better.trim() || sameWords(said, value.better, id) ? null : { said, ...value };
}

/**
 * Makes up a chance encounter to play, in the shape of a scene of languages.js.
 * `person`, if any, was met before. `practise`, if any, is a mistake to give chances for.
 */
export async function inventEncounter({ id, profile, person, practise, ...options }) {
  const { where, what, manner, complication, name } = ingredients(id, profile.people.map((p) => p.name));
  const system = [
    `You invent short role-plays for one adult, ${help(id).speaker} who practises speaking ${languageName(id)} at level ${profile.level} (${LEVELS[profile.level]}).`,
    `Make one believable chance encounter in ${LANGUAGES[id].place} out of the ingredients you receive: everyday, a little surprising, never violent, romantic or medical. The learner meets exactly one person. Change an ingredient if the scene makes no sense otherwise.`,
    `Write ${helper(id) === "en" ? "" : "every field, the title too, "}in plain ${help(id).name}, and keep what the learner must say within reach of their level.`,
    `title: two to four words. situation: one or two short sentences that tell the learner, as ${help(id).you}, where they are and what has just happened. role: who the other person is and how they behave, in a few words that ${helper(id) === "en" ? "start with a or the" : `are not a sentence, such as: ${help(id).role}`}, without a name.`,
    "goal: what the learner must achieve by talking, as one instruction with two parts, such as: Ask what happened, and agree on where to meet.",
    "complication: one sentence on what goes wrong halfway, as an instruction to the actor who plays the other person. It makes the first plan fail. The title, situation and goal must not give it away. new_goal: what the learner must then do about it, as one short instruction, such as: Find another way to get the key today.",
    ...(person ? ["The learner has met this person before. Let the new encounter follow from what happened then, so that how it ended has consequences now. Keep who they are, and remind the learner in the situation where they know each other from."] : []),
    ...(practise ? ["Choose the situation and the goal so that the learner naturally needs the point of grammar or wording they are given to practise. Do not mention it."] : []),
  ].join("\n");
  const who = person ? `The other person is ${person.name}, ${person.role}. What happened before: ${memories(person)}` : `The other person is called ${name} and is ${manner}.`;
  const { new_goal: newGoal, ...value } = await ask({
    ...options,
    schema: encounterSchema,
    temperature: 0.9,
    messages: [{ role: "system", content: system }, { role: "user", content: `Where: ${where}. What happens: ${what}. ${who} What goes wrong halfway: ${complication}.${practise ? ` To practise: ${practise}` : ""}` }],
  });
  // The role continues a sentence wherever it is used.
  value.role = person?.role ?? value.role.trim().replace(/[.。]$/, "").replace(helper(id) === "en" ? /^(An?|The) / : /^\p{Lu}/u, (start) => start.toLowerCase());
  return { id: "random", ...value, newGoal, after: complicationAfter(), practise, person: person ?? { name, role: value.role, met: [] } };
}

// ---- Lessons and practice ------------------------------------------------------

/** Writes the phrases of a lesson about something the learner is interested in. */
export async function writePhrases({ id, profile, lesson, ...options }) {
  const language = languageName(id);
  const system = [
    `You write lessons for one adult, ${help(id).speaker} learning ${language} at level ${lesson.level} (${LEVELS[lesson.level]}).`,
    `Choose the five phrases that will help them most in the conversation you are told about. The learner will say these phrases, so write them from the learner's side. ${LEVEL_RULES[lesson.level]}`,
    "Every phrase is one complete sentence that is useful in many conversations about the topic. Vary the verbs, and include one question. Go from easy to harder.",
    `${help(id).field}: the sentence in natural, correct ${help(id).name}. answer: the most natural way to say it in ${language}, free of errors.${id === "zh" ? " Use simplified characters. pinyin is the tone-marked pinyin of answer." : ""}`,
  ].join("\n");
  const { phrases } = await ask({
    ...options,
    schema: phrasesSchema(id === "zh", help(id).field),
    messages: [{ role: "system", content: system }, { role: "user", content: `The topic: ${topicText(lesson.topic)}\nThe conversation: ${lesson.goal}${profile.facts.length ? `\nAbout the learner: ${profile.facts.join(" ")}` : ""}` }],
  });
  return phrases.map((x) => named(id, x));
}

/** Writes four sentences to translate that all need what the learner keeps getting wrong. */
export async function writeExercises({ id, profile, mistake, ...options }) {
  const language = languageName(id);
  const system = [
    `You write speaking exercises for one adult, ${help(id).speaker} learning ${language} at level ${profile.level} (${LEVELS[profile.level]}).`,
    `They keep making one mistake. Write four different short sentences for them to say in ${language}, each of which can only be said correctly by getting exactly that point right. Go from easy to harder, use everyday situations and common words, and vary the subject and the verb. Do not reuse the learner's own sentence.`,
    `${help(id).field}: the sentence in natural ${help(id).name}, without hints. answer: the most natural way to say it in ${language}, free of errors.${id === "zh" ? " Use simplified characters. pinyin is the tone-marked pinyin of answer." : ""}`,
  ].join("\n");
  const { exercises } = await ask({
    ...options,
    schema: exercisesSchema(id === "zh", help(id).field),
    messages: [{ role: "system", content: system }, { role: "user", content: `The mistake: ${mistake.pattern}\nThey said: ${mistake.said}\nCorrect is: ${mistake.better}` }],
  });
  return exercises.map((x) => named(id, x)).filter((x, i) => x.english.trim() && x.answer.trim() && exercises.findIndex((y) => sameWords(x.answer, y.answer, id)) === i);
}

/** The recognizer hears sounds and guesses the characters, above all in short answers. */
async function soundsAlike(a, b) {
  const [one, other] = await Promise.all([a, b].map(async (text) => (await fetch(`/pinyin?text=${encodeURIComponent(text)}`)).text()));
  return one !== "" && one === other;
}

// "réserver" and "réservé" cannot be told apart when the word stands alone.
const spokenEnding = (word) => word.replace(/(er|ez|ée?s?)[\s.!?]*$/iu, "é");
const sameFrenchWord = (a, b) => !/\s/.test(b.trim()) && sameWords(spokenEnding(a), spokenEnding(b), "fr");

/**
 * Judges an answer to an exercise: { right, better, pinyin, why }. An answer in the
 * expected words, or the old mistake said again, needs no model. `match`, for a spoken
 * answer, tells whether it can be the expected one after all. If it can, but not
 * surely, a wrong answer is marked as `unsure`.
 */
export async function judge({ id, exercise, said, match, ...options }) {
  const { english, answer, pinyin, mistake } = exercise;
  if (sameWords(said, answer, id)) return { right: true, better: answer, pinyin, why: "" };
  if (english === undefined && sameWords(said, mistake.said, id)) return { right: false, better: answer, pinyin, why: mistake.pattern };
  if (id === "zh" && (await soundsAlike(said, answer))) return { right: true, better: answer, pinyin, why: "" };
  if (id === "fr" && sameFrenchWord(said, answer)) return { right: true, better: answer, pinyin, why: "" };
  const fit = await match?.(answer);
  if (fit === "yes") return { right: true, better: answer, pinyin, why: "" };
  const verdict = await judgeByModel({ id, exercise, said, ...options });
  return { ...verdict, unsure: !verdict.right && fit === "maybe" };
}

async function judgeByModel({ id, exercise, said, ...options }) {
  const { english, answer, pinyin, mistake } = exercise;
  const task = english === undefined ? `to correct their own sentence "${mistake.said}"` : `to say in ${languageName(id)}: "${english}"`;
  const value = await ask({
    ...options,
    schema: verdictSchema(id === "zh"),
    temperature: 0,
    messages: [
      { role: "system", content: `You are a careful ${languageName(id)} teacher who checks one spoken answer. It was written down by speech recognition, so ignore punctuation, capitals and spelling.` },
      { role: "user", content: `The learner was asked ${task}
One good answer: ${answer}
The learner said: ${said}

better: the learner's sentence with real errors of grammar or word choice corrected, changing as little as possible. If it is correct, copy it exactly, even if it differs from the good answer: another word, an added pronoun, a small extra detail, or the forms of a man or of a woman are not errors.${helper(id) === "en" ? "" : ` What the ${help(id).name} sentence leaves open, such as he or she, the learner may choose.`}${id === "zh" ? "\npinyin: the tone-marked pinyin of better." : ""}
why: one short sentence ${explained(id)} that names the error and the rule, or empty if you changed nothing.
fits: true if the learner's sentence says what was asked, whatever its errors. false if it means something else or is only a part of it.` },
    ],
  });
  if (!value.fits) return { right: false, better: answer, pinyin, why: value.why || tr`That does not say quite what was asked.` };
  const right = !value.better.trim() || sameWords(said, value.better, id);
  return { right, better: right ? said : value.better, pinyin: value.pinyin, why: right ? "" : value.why };
}

// ---- Recap --------------------------------------------------------------------

/** `scene.aim`, if any, is what the learner had to achieve. The recap then says whether they did. */
export function writeRecap({ id, profile, scene, person, self, turns, ...options }) {
  const chinese = id === "zh";
  const system = [
    `You keep the learning record of one adult, ${help(id).speaker} learning ${languageName(id)} at level ${profile.level}.`,
    "You receive the current record, a transcript of a conversation with their tutor, and the corrections made during it.",
    `Write in ${help(id).name}, except for quoted sentences and card fronts and examples. Judge only what the transcript shows, and quote only what is in it.`,
    `summary: one or two sentences on what they managed to talk about, addressed to them as ${help(id).you}. went_well: one specific thing they said correctly, quoted from a line that is not marked as having a mistake.`,
    "mistakes: the updated list of recurring error patterns, most important first, taken from the record and the corrections only. Merge duplicates. Leave it empty if there are none.",
    "next_focus: one concrete thing to practise next time.",
    ...(person ? [`memory: one or two short sentences in English on how it ended between the learner and ${person.name}, and what ${person.name} will remember about the learner: a promise, a favour, a quarrel, something they told. Write in the past tense and call them ${person.name} and the learner.${helper(id) === "en" ? "" : ` told: the same in ${help(id).name}, addressed to the learner as ${help(id).you}.`}`] : []),
    ...(self ? [
      `memory: one or two short sentences in English on what you, the tutor, will remember of this conversation: what it was about, the most telling detail, and anything you told about yourself or promised. Write in the past tense, and call them the tutor and the learner, who is they. told: the same in ${help(id).name}, addressed to the learner as ${help(id).you}, with ${NAME} for the tutor.`,
      `plans: what the learner said they are going to do, or are waiting for, after this conversation, so that you can ask how it went. One ${help(id).name} sentence for each, in the pattern "Is going to ... with ... on ...", with the day and the people they named. Empty if they told of none.`,
      // No examples here: a small model once took one over as a fact about the learner.
      `new_facts: lasting facts that the learner stated about themselves and that are not in the record yet, such as their name, people and animals in their life, home, work and hobbies, as short ${help(id).name} sentences that start with the verb. What happened on one day or how they feel now does not last, so leave it out, and plans too. Only what the learner said counts, not what the tutor said or guessed. Empty if there is nothing new.`,
      "outdated: the numbers of the facts in the record that the learner has now said to be wrong or no longer true. Usually empty.",
      "Leave health, money, religion, politics and other sensitive matters out of memory, plans and new_facts.",
    ] : []),
    ...(scene.aim ? [`reached: true only if the transcript shows that the learner themselves achieved all of this: ${scene.aim}`] : []),
    `cards: three to six useful words or short phrases from the transcript, not trivial for their level. front is in ${languageName(id)}, back is its ${help(id).name} meaning, example is one short sentence in ${languageName(id)}.${chinese ? " pinyin is the tone-marked pinyin of front." : ""}`,
  ].join("\n");
  const record = JSON.stringify({ mistakes: profile.mistakes.map(({ pattern, said, better }) => ({ pattern, said, better })), ...(self && { facts: profile.facts.map((x, i) => `${i + 1}. ${x}`) }) });
  const transcript = turns.map((t) => `${t.who === "tutor" ? "Tutor" : t.fix ? "Learner (has a mistake)" : "Learner"}: ${t.text}`).join("\n");
  const fixes = turns.filter((t) => t.fix).map((t) => `"${t.fix.said}" should be "${t.fix.better}": ${t.fix.why}`).join("\n");
  return ask({
    ...options,
    schema: recapSchema(chinese, person, scene.aim, self, self || helper(id) !== "en"),
    length: 2000,
    messages: [
      { role: "system", content: system },
      { role: "user", content: `Record: ${record}\n\nScene: ${scene.title}\n\nTranscript:\n${transcript.slice(-9000)}\n\nCorrections:\n${fixes || "none"}` },
    ],
  });
}

// ---- Stories -------------------------------------------------------------------

/** Every request about a story begins alike, so that the model reads the story only once. */
const storyMessages = (id, level, story, task) => [
  {
    role: "system",
    content: [
      `You are a patient and careful ${languageName(id)} teacher. One adult, ${help(id).speaker} at level ${level} (${LEVELS[level]}), has heard this story and now tells it again aloud, in their own words:`,
      ...Array.from({ length: story.parts }, (_, i) => `Part ${i + 1}: ${story.lines.filter((l) => l.part === i).map((l) => l.text).join(id === "zh" ? "" : " ")}`),
      "The learner's words come from speech recognition, so ignore punctuation, capitals, spelling and misheard names.",
    ].join("\n"),
  },
  { role: "user", content: task },
];

const toldSoFar = (told) => (told.length ? `The learner has told this so far:\n${told.join("\n")}` : "The learner has not begun yet.");

/** One question that helps the learner to go on. */
export function helpTelling({ id, level, story, told, ...options }) {
  const chinese = id === "zh";
  return ask({
    ...options,
    schema: object({ question: text, ...(chinese && { pinyin: text }), [help(id).field]: text }),
    messages: storyMessages(id, level, story, `${toldSoFar(told)}

The learner is stuck. question: one short, easy question in ${languageName(id)} about what happens next in the story, after the last thing they told. Do not give the answer away. ${LEVEL_RULES[level]}${chinese ? " Use simplified characters. pinyin is the tone-marked pinyin of question." : ""} ${help(id).field}: the question in ${help(id).name}.`),
  }).then((value) => named(id, value));
}

/** Corrects one piece of what the learner told. Resolves null when there was nothing to correct. */
export async function checkTold({ id, level, story, said, ...options }) {
  const value = await ask({
    ...options,
    schema: checkSchema(id === "zh"),
    temperature: 0,
    messages: storyMessages(id, level, story, `The learner now says:

${said}

The words may stop in the middle of a sentence, and they need not be those of the story. Neither is an error.
${checkRules(id)}`),
  });
  return !value.better.trim() || sameWords(said, value.better, id) ? null : { said, ...value };
}

/** Finds which parts of the story were told: { told: [true, ...], went_well }. */
export function weighTold({ id, level, story, told, ...options }) {
  return ask({
    ...options,
    schema: object({ told: { ...list({ type: "boolean" }, story.parts), minItems: story.parts }, went_well: text }),
    temperature: 0,
    messages: storyMessages(id, level, story, `${toldSoFar(told)}

The learner has finished. told: for each part of the story, in order, true if the learner told the main thing that happens in it, however simply and whatever the mistakes, and false if it is missing. went_well: one short sentence in ${help(id).name}, addressed to the learner as ${help(id).you}, that names one thing they told well.`),
  });
}

// ---- Setup -------------------------------------------------------------------

/**
 * state: "missing" (Ollama is not installed), "stopped", "no-model" or "ready".
 * voices: "missing", "ready" or "unavailable" (they do not run on this system).
 * hearing: the same for the recognizer of each language.
 */
export async function status(model) {
  const { ollama, ...speech } = await (await fetch("/status")).json();
  return { ...speech, state: ollama === "running" ? await modelState(model) : ollama };
}

async function modelState(model) {
  const { models } = await (await fetch("/api/tags")).json();
  return models.some((m) => m.name === model) ? "ready" : "no-model";
}

export const downloadModel = (model, onProgress) => download("/api/pull", { model }, onProgress);

export const downloadVoices = (onProgress) => download("/voices", {}, onProgress);

/** Downloads the recognizer of a language. */
export const downloadHearing = (language, onProgress) => download("/hearing", { language }, onProgress);

async function download(path, body, onProgress) {
  const parts = {};
  for await (const line of lines(path, body)) {
    if (line.total) parts[line.digest] = [line.completed ?? 0, line.total];
    const all = Object.values(parts);
    onProgress(all.reduce((n, p) => n + p[0], 0), all.reduce((n, p) => n + p[1], 0));
  }
}

/** Loads the model into memory ahead of the first conversation. */
export async function warm(model) {
  for await (const _ of lines("/api/chat", { model, messages: [], keep_alive: "30m", options: OPTIONS }));
}

/**
 * loaded: whether the model is in memory. layers: how many of its layers are on
 * the graphics card and how many it has, or null if Ollama's log does not say.
 */
export async function performance(model) {
  const response = await fetch("/performance");
  if (!response.ok) throw new Error(`no performance figures: ${response.status}`);
  const { loaded, ...rest } = await response.json();
  return { loaded: loaded.includes(model), ...rest };
}
