# Engineering review

January 2027, version 0.26.2. Scope: the Windows app (its window, local server, downloads, learning data, prompts and interface), the installer, the tests and the documentation. The former Android version, still named Trevoci, was removed: it was no longer developed and needed a paid API key.

## Findings and changes

| # | Severity | Finding | Change |
|---|---|---|---|
| 1 | High | The server accepted `null`, `{}` or `[]` in place of all the learning data, and the app then began anew as if nothing had been learned | The server refuses anything that is not learning data. Such a file on the disk counts as damaged, and the copies are offered |
| 2 | Medium | The window asked Google for a spelling dictionary at every start, although the guide says that only downloads use the internet. The spelling check was switched off too late to prevent it | No language is set for it. A test records every address that a start contacts |
| 3 | Medium | A data file or backup with a list that is not a list passed as good. The first screen then stopped for ever, without a way to a copy | The shape is checked. A backup like that is refused, and a data file leads to the copies |
| 4 | Medium | If the process that draws the window stopped, for example without memory on the graphics card, an empty window stayed | Orbish says so and shows the window again |
| 5 | Medium | Nothing tested a change, and releases were made by hand. The guide described an installer that the release did not have | CI runs every test on GitHub, then makes, installs, starts and removes the Windows download. Publishing a release adds the files |
| 6 | Low | A download that was stopped left up to 490 MB behind | It is deleted |
| 7 | Low | The security policy of the page did not limit forms and base addresses | It does |
| 8 | Low | `package.sh` failed with a relative output folder | It works from any folder |
| 9 | Low | The guide assumed an AMD graphics card | It names none |

## What was already right

The server listens only on this PC, refuses other host names and needs a header that other websites cannot send. The window has Electron's sandbox, no access to Node, only the microphone and copying among its permissions, and opens links outside. Downloads have fixed checksums, and unpacking refuses paths outside its folder. Data is written beside the old file and then put in its place, with a copy for each of seven days. What the model writes is escaped before it is shown.

## Checks run

| Check | Result |
|---|---|
| `npm test` | 86 of 86 |
| `test/screens.mjs` | Passed: the whole interface, with stand-ins for Ollama and speech |
| `test/window.mjs` | Passed. Its new parts fail with the code of 0.26.1 |
| On GitHub, with Windows: unit tests, then `Orbish-Setup.exe` made, installed silently, started and removed | Passed. The installed app answered as 0.26.2 and loaded its speech library, and the learning data stayed after removing it |
| axe-core, WCAG 2.2 A and AA tags, on the 62 pictures that `screens.mjs` takes | No violations, no sideways scrolling |
| `npm audit` | No known vulnerabilities |

## Not checked

- **The language model, the voices and the recognizers themselves.** They need downloads of about 9 GB, and a graphics card. The tests use stand-ins, so this review says nothing about the quality of answers, corrections or listening, or about speed.
- **A PC with a graphics card, and a real microphone.**
- **The lesson phrases, stories and translations.** No native speaker has read them.
- **A signed program.** Windows still warns at the first start.

## Remaining limits

- Going back to a copy or a backup checks the shape of the lists, not each card in them.
- The questions that Windows shows when something stops are in English, whatever the language of the app.
- The AI can be wrong, as the [limits in the guide](../windows/README.md#limits) say.
