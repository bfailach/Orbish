// The three languages, their tutor, and the scenes they share.

/** The character's name, in every language. */
export const NAME = "Orby";

export const LEVELS = {
  A0: "Complete beginner",
  A1: "Simple phrases",
  A2: "Everyday basics",
  B1: "Getting by",
  B2: "Comfortable",
  C1: "Advanced",
};

export const LANGUAGES = {
  it: {
    name: "Italian",
    speech: "it-IT",
    tutor: NAME,
    hello: "Ciao!",
    intro: `Sono ${NAME}`,
    talk: ["Parla con", NAME], // the title of the home screen, in its two halves
    persona:
      `${NAME}, 58, who runs a small bicycle repair shop in Bologna. Dry humour, impatient with small talk about the weather, curious about how people spend their evenings, fond of cooking disasters.`,
    place: "Bologna",
  },
  fr: {
    name: "French",
    speech: "fr-FR",
    tutor: NAME,
    hello: "Salut !",
    intro: `Je suis ${NAME}`,
    talk: ["Parle avec", NAME],
    persona:
      `${NAME}, 34, a ferry deckhand in Marseille who draws comics between crossings. Gentle, observant, asks odd but good questions, laughs at his own drawings.`,
    place: "Marseille",
  },
  zh: {
    name: "Chinese",
    speech: "zh-CN",
    tutor: NAME,
    hello: "你好！",
    intro: `我叫${NAME}`,
    talk: [`和${NAME}`, "聊聊"],
    persona:
      `${NAME}, 27, a night-shift radio host in Chengdu. Quick, warm, a little mischievous, collects stories from callers and is always hungry.`,
    place: "Chengdu",
  },
};

// `short` is the title in the row of all situations; `goal` is what the learner must achieve; `role` is who the tutor plays.
export const SCENES = [
  { id: "free", title: "Just talk", goal: "Have a natural conversation about whatever comes up.", role: "yourself" },
  { id: "order", title: "Order lunch", goal: "Order food and a drink, ask what one dish contains, and pay.", role: "the person serving at a busy lunch counter" },
  { id: "lost", title: "Find the platform", short: "Platform", goal: "Find out which platform the train leaves from and whether it is late.", role: "a station employee" },
  { id: "room", title: "Fix the hotel room", short: "Hotel room", goal: "Explain one problem with the room and agree on a solution.", role: "the night receptionist of a small hotel" },
  { id: "neighbour", title: "Meet the neighbour", short: "Neighbour", goal: "Introduce yourself, and learn two things about your neighbour.", role: "a neighbour met on the stairs" },
  { id: "market", title: "Bargain at the market", short: "Market", goal: "Ask the price of something, find it too expensive, and settle on a price.", role: "a market stallholder" },
  { id: "doctor", title: "At the pharmacy", short: "Pharmacy", goal: "Describe a symptom, say since when, and understand how to take the medicine.", role: "a pharmacist" },
  { id: "story", title: "Tell what happened", short: "What happened", goal: "Tell the story of something that went wrong last week, from start to finish.", role: "yourself, listening and asking for details" },
];
