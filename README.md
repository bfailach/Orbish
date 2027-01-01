<p align="center">
  <img src="docs/images/hero.webp" alt="Orbish. Speak with Orby: learn a language by speaking it" width="100%">
</p>

<p align="center">
  <a href="#get-orbish"><img src="docs/images/pill-get.webp" alt="Get Orbish" height="44"></a>&nbsp;
  <a href="#your-first-conversation"><img src="docs/images/pill-start.webp" alt="First conversation" height="44"></a>&nbsp;
  <a href="windows/README.md"><img src="docs/images/pill-guide.webp" alt="User guide" height="44"></a>&nbsp;
  <a href="#what-comes-next"><img src="docs/images/pill-next.webp" alt="What comes next" height="44"></a>
</p>

Orbish is a Windows app for learning **Italian, French or Mandarin** by speaking it. You talk, and Orby, a glass orb with a pixel face, answers aloud at your level. The language model, the voices and the speech recognition run on your own PC, so there is no account, key or fee, and nothing you say leaves it.

## Talk

Talk about anything, or act out a situation such as ordering lunch or fixing the hotel room. If your sentence had a mistake, the wrong words are struck out, the right ones stand beside them, and one line says why. Then you can say it again.

<p align="center">
  <img src="docs/images/talk.jpg" alt="A conversation in Italian: in Ieri sera ho andato al cinema, ho is struck out and sono stands beside it, and Orby asks which film you saw" width="100%">
</p>

*Random encounter* makes up a new situation each time, and something always goes wrong halfway. In Mandarin, Orbish also draws the pitch of each syllable you said beside Orby's. It is a picture, not a score.

## Learn

The lessons are a map: one path with eight lessons for each level from A0 to B2, and branches for the topics you like. Each lesson teaches five phrases and ends in a situation that calls for them.

<p align="center">
  <img src="docs/images/lessons.jpg" alt="The map of lessons at level A2, with the topics music and food branching off the path" width="100%">
</p>

There are also sixty short stories in each language. You listen, read along, then tell the story in your own words.

<p align="center">
  <img src="docs/images/stories.webp" alt="Sixty stories, on twelve topics from music to history" width="100%">
</p>

## Review

What you learn comes back as cards, at longer and longer intervals, and you answer them aloud. A mistake that keeps returning gets exercises of its own, and leaves the list after three passes on different days.

<p align="center">
  <img src="docs/images/review.webp" alt="Say it aloud: cards come back after 1, 3, 7, 16, 35 and 80 days" width="100%">
</p>

## Progress

Orby remembers what lasts about you, what you were going to do and what you talked about, and asks how it went. You can correct all of it, or let Orby forget it.

<p align="center">
  <img src="docs/images/memory.webp" alt="Orby remembers: has a dog called Pepe, starts a new job in March, is going to cook on Saturday. Each can be changed or forgotten" width="100%">
</p>

Learning also earns sparks, which buy colours, faces and things to wear for Orby. No real money is involved.

<p align="center">
  <img src="docs/images/shop.jpg" alt="The shop, with Orby trying on headphones" width="100%">
</p>

## Get Orbish

You need a Windows PC with a graphics card that can hold the language model: a download of about 8 GB, or 7 GB for the smaller one.

1. Install [Ollama](https://ollama.com/download/windows), which runs the language model. No account is needed.
2. Download **[Orbish-Setup.exe](https://github.com/bfailach/Orbish/releases/latest/download/Orbish-Setup.exe)**, open it and press Install. It needs no administrator rights.
3. Open Orbish from the Start menu.

[Releases](https://github.com/bfailach/Orbish/releases/latest) also have a zip, for use without installing: extract all of it into a folder where it can stay, and open `Orbish.exe` there. Version 0.26.1 and earlier have only the zip.

> [!NOTE]
> The program is not code-signed yet, so Windows may warn you the first time. Choose **More info → Run anyway**. You can check the download against `SHA256SUMS.txt` in the release.

## Your first conversation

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

## What happens when you speak

Each answer passes through three models, all of them on your PC:

- **Listening**: [Parakeet Ultra](https://huggingface.co/moondream/parakeet-ultra) for Italian and French, or [SenseVoice](https://github.com/FunAudioLLM/SenseVoice) for Mandarin, turns your voice into text.
- **Thinking**: [Gemma 4](https://ollama.com/library/gemma4), through Ollama, corrects your sentence and writes Orby's reply. It runs on the graphics card.
- **Speaking**: [Supertonic 3](https://github.com/supertone-oss-archive/supertonic) or, for Mandarin, [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh) says it aloud, beginning with the first sentence while the rest is still being written.

The internet is only used for the downloads, and a test checks that starting Orbish contacts nothing beyond your PC. What you learn is kept in one file on your PC, with a copy for each of the last seven days you used Orbish.

> [!IMPORTANT]
> A model of this size misses some mistakes, and sometimes corrects a sentence that was fine. No native speaker has checked the lesson phrases yet. Treat a correction as good advice, not as a rule book. The guide lists [all the limits](windows/README.md#limits) and [the studies behind the method](windows/README.md#what-the-method-rests-on).

## What comes next

<p align="center">
  <img src="docs/images/roadmap.webp" alt="The roadmap as a map of lessons, in three rows: next, then and later" width="100%">
</p>

These are ideas, not promises, and the order may change. They come from an audit of the app, which looked for what gets in the way of learning.

<details>
<summary><strong>The same as a list</strong></summary>

- **Next, understand more:** click any word for its meaning and sound, a list of your own cards, asking why something was wrong, and rereading past conversations.
- **Then, listen better:** corrections that accept everyday speech, faster listening in long answers, cards to listen to, and a daily reminder.
- **Later, go further:** reviews that adapt to you, short grammar pages, lessons and stories for C1, and a trial of feedback on single sounds.

A public release also needs a signed download and a notice when there is a new version.

</details>

## Working on it

The app is plain JavaScript, with no build step. You need [Git](https://git-scm.com/downloads), [Node.js](https://nodejs.org) 22 or later, and Ollama:

```sh
git clone https://github.com/bfailach/Orbish.git
cd Orbish/windows
npm ci
npm start                          # opens the app
npm test                           # unit tests
./package.sh <output folder>       # makes the installer and the zip, in a Unix shell
```

Two more tests drive the whole interface and the real window, with stand-ins for the language model and the microphone. They need [Playwright](https://playwright.dev) and Ollama's port, so stop Ollama first:

```sh
PLAYWRIGHT=/path/to/playwright node test/screens.mjs <output folder>
PLAYWRIGHT=/path/to/playwright node test/window.mjs <output folder>
```

GitHub runs all of these for every change. It also makes the Windows installer, installs it, starts Orbish and removes it again. Publishing a release whose tag is `v` and the version in `package.json` adds the files to it.

The guide says [what each file does](windows/README.md#how-it-is-put-together), and the [engineering review](docs/engineering-review.md) what was checked and what was not.

Where things are:

```text
windows/      The current app (Electron and plain JavaScript)
├── web/      Interface, lessons, stories and prompts
├── test/     Unit, screen and window tests
└── *.mjs     Window, local server, voices, listening and tones
android/      The first version, still named Trevoci; needs a Claude API key
tools/        Scripts that make the images of this page
docs/images/  Those images
```

Orbish was called Trevoci up to version 0.13.

## Licence

Orbish is free software, released under the [GNU Affero General Public License v3.0](LICENSE). You may use, change and share it, as long as you share your changes under the same licence.

The voices, models, libraries and font it builds on have [licences of their own](windows/README.md#voices-and-licenses).
