<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/images/banner-light.svg">
    <img src="docs/images/banner-dark.svg" alt="Orbish: learn a language by speaking it" width="100%">
  </picture>
</p>

<p align="center">
  <strong>Learn Italian, French or Mandarin by talking to a glass orb.</strong><br>
  Orby listens, answers aloud and puts your mistakes right, and all of it runs on your own PC.
</p>

<p align="center">
  <a href="windows/package.json"><img alt="Version" src="https://img.shields.io/github/package-json/v/bfailach/trevoci?filename=windows%2Fpackage.json&style=flat-square&color=9a8cff&label=version"></a>
  <img alt="Windows" src="https://img.shields.io/badge/Windows-x64-0078d4?style=flat-square">
  <img alt="Electron 45" src="https://img.shields.io/badge/Electron-45-2b2e3a?style=flat-square&logo=electron&logoColor=9feaf9">
  <img alt="Language model: Gemma 4, through Ollama" src="https://img.shields.io/badge/Gemma_4-Ollama-f06ab8?style=flat-square&logo=ollama&logoColor=white">
  <img alt="No account, no key" src="https://img.shields.io/badge/account-none-7fd8a4?style=flat-square">
</p>

<p align="center">
  <a href="#get-orbish"><strong>Get Orbish</strong></a> ·
  <a href="#features">Features</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="windows/README.md">User guide</a> ·
  <a href="#working-on-it">Working on it</a>
</p>

<p align="center">
  <img src="docs/images/orbish-demo.webp" alt="A conversation in Italian: Orby asks what you did last night, you answer with a mistake, and Orby strikes out the wrong word, shows the right one and asks the next question" width="100%">
  <br>
  <sub>Recorded in the app, with prepared sentences in place of the language model and the microphone.</sub>
</p>

## About

Orbish is a desktop app for learning a language by speaking it. You talk, and Orby, an orb with a pixel face, answers aloud in Italian, French or Mandarin, at your level. If your sentence had a mistake, you see what was wrong and why, and you can say it again.

Around the conversation there is a whole course: lessons, situations to act out, stories to retell and cards to review, with a plan made anew each day. The language model, the voices and the speech recognition run on your PC, so there is no account, key or fee, and nothing you say leaves it.

## Features

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/images/features-light.svg">
    <img src="docs/images/features-dark.svg" alt="Features: talk with Orby, corrections, 40 lessons, 60 stories, spoken review, mistake practice, Mandarin tones, Orby remembers, on your PC, sparks" width="100%">
  </picture>
</p>

<details>
<summary><strong>Feature details</strong></summary>

- **Talk with Orby** about anything, or act out a situation such as ordering lunch or fixing the hotel room. *Random encounter* makes up new ones, and something always goes wrong halfway.
- **Corrections** as you talk: the wrong words struck out, the right ones beside them, and one sentence on why.
- **40 lessons** on a map, eight for each level from A0 to B2, with branches for the topics you like. Each one teaches five phrases and ends in a situation that calls for them.
- **60 stories** in each language: listen, read along, then tell it in your own words.
- **Spoken review**: cards return after 1, 3, 7, 16, 35 and 80 days, and you answer them aloud.
- **Mistake practice** for what keeps going wrong. After three passes on different days, the mistake leaves the list.
- **Mandarin tones**: the pitch of each syllable you said, drawn beside Orby's. It is a picture, not a score.
- **Orby remembers** lasting facts about you, your plans and what you talked about. You can correct all of it, or let Orby forget it.
- **Four languages for the app itself**: English, Italian, French and Chinese.
- **Sparks**, earned by learning, buy colours, faces and things to wear for Orby. No real money is involved.

</details>

<table>
  <tr>
    <td width="33%"><img src="docs/images/lessons.jpg" alt="The map of lessons at level A2, with topics branching off the path"></td>
    <td width="33%"><img src="docs/images/stories.jpg" alt="The story The old piano, ready to listen to"></td>
    <td width="33%"><img src="docs/images/shop.jpg" alt="The shop, with Orby trying on headphones"></td>
  </tr>
  <tr>
    <td align="center"><sub>Lessons</sub></td>
    <td align="center"><sub>Stories</sub></td>
    <td align="center"><sub>Shop</sub></td>
  </tr>
</table>

## Get Orbish

You need a Windows PC with a graphics card that can hold the language model (a download of about 8 GB, or 7 GB for the smaller one), [Ollama](https://ollama.com/download/windows), [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org) 22 or later. Then run it from the source:

```sh
git clone https://github.com/bfailach/trevoci.git
cd trevoci/windows
npm ci
npm start
```

> [!NOTE]
> There is no ready-made download of the current version yet. [`package.sh`](windows/package.sh) makes a zip with `Orbish.exe`, which needs neither Git nor Node.js. It is not code-signed, so Windows may ask you to confirm the first time.

## Quick start

1. Open Orbish and download what it offers: the language model, Orby's voices (about 0.5 GB) and listening for your language (160 MB for Chinese, 490 MB for Italian and French together). This happens once.
2. Choose a language, what you like, your minutes for each day and your level. If you are not sure of the level, take the test.
3. Press **Start**, then press **Space** and speak. Orby answers when you pause.
4. If a correction appears, press **Say it** and try the sentence again. If you are stuck, press **Help me**.
5. Press **End** for a recap, with new cards for the days to come.
6. Follow **Your plan for today** on the first screen, or open **Learn** to choose for yourself.

The [user guide](windows/README.md) covers every screen, what to do if something is wrong, and the known limits.

<details>
<summary><strong>Keyboard shortcuts</strong></summary>

| Shortcut | Action |
| --- | --- |
| Space | Speak, or interrupt Orby |
| Left, Right | Choose another situation |
| Ctrl and +, Ctrl and - | Larger or smaller text |
| F11 | Fill the screen |

</details>

## How it works

Each answer passes through three models, all of them on your PC:

- **Listening**: [Parakeet Ultra](https://huggingface.co/moondream/parakeet-ultra) for Italian and French, or [SenseVoice](https://github.com/FunAudioLLM/SenseVoice) for Mandarin, turns your voice into text.
- **Thinking**: [Gemma 4](https://ollama.com/library/gemma4), through Ollama, corrects your sentence and writes Orby's reply. It runs on the graphics card.
- **Speaking**: [Supertonic 3](https://github.com/supertone-oss-archive/supertonic) or, for Mandarin, [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh) says it aloud, beginning with the first sentence while the rest is still being written.

The internet is only used for the downloads. What you learn is kept in one file on your PC, with a copy for each of the last seven days you used Orbish.

> [!IMPORTANT]
> A model of this size misses some mistakes, and sometimes corrects a sentence that was fine. No native speaker has checked the lesson phrases yet. Treat a correction as good advice, not as a rule book. The guide lists [all the limits](windows/README.md#limits) and [the studies behind the method](windows/README.md#what-the-method-rests-on).

## Working on it

The app is plain JavaScript, with no build step. After `npm ci` in `windows/`:

```sh
npm start                          # opens the app
npm test                           # unit tests
./package.sh <output folder>       # makes the Windows zip, in a Unix shell
```

Two more tests drive the whole interface and the real window, with stand-ins for the language model and the microphone. They need [Playwright](https://playwright.dev) and Ollama's port, so stop Ollama first:

```sh
PLAYWRIGHT=/path/to/playwright node test/screens.mjs <output folder>
PLAYWRIGHT=/path/to/playwright node test/window.mjs <output folder>
```

The guide says [what each file does](windows/README.md#how-it-is-put-together).

## Project structure

```text
windows/      The current app (Electron and plain JavaScript)
├── web/      Interface, lessons, stories and prompts
├── test/     Unit, screen and window tests
└── *.mjs     Window, local server, voices, listening and tones
android/      The first version, still named Trevoci; needs a Claude API key
tools/        Scripts that draw and record the images of this page
docs/images/  Those images
```

Orbish was called Trevoci up to version 0.13, and the repository still is.

## Roadmap

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/images/roadmap-light.svg">
    <img src="docs/images/roadmap-dark.svg" alt="Roadmap drawn as the lesson map: what is shipped in 0.26, then ideas for next, then and later, up to a public release" width="100%">
  </picture>
</p>

The roadmap is drawn like the lesson map: each row is a theme, read from left to right. It comes from an audit of the app, which looked for what gets in the way of learning.

<details>
<summary><strong>Roadmap as a list</strong></summary>

| Theme | Shipped | Next | Then | Later |
| --- | --- | --- | --- | --- |
| Words | ✅ 60 stories in each language | Click any word for its meaning, sound and a card | A card list to search, edit and add to | Lessons and stories for C1 |
| Correction | ✅ Corrections and mistake practice | Accept everyday speech | Ask why, with two examples | Short grammar pages |
| Memory | ✅ Orby remembers you and your plans | Conversation history | Listening cards | Reviews that adapt to you |
| Speech | ✅ Voices and listening on your PC | Faster listening in long answers | A daily reminder in Windows | Pronunciation of single sounds, as a trial |

**Public release**: a signed download, a licence, and a notice when there is a new version.

</details>

## Licence

Orbish has no licence yet, so the code can be read here but not reused. The models, libraries and fonts it builds on have [licences of their own](windows/README.md#voices-and-licenses).
