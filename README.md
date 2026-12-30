# SyllabusAudit

**Check a syllabus against your own requirements, with the evidence beside each answer.**

Reviewing syllabuses by hand means searching each one for the same items. SyllabusAudit helps lecturers, programme leads and quality assurance reviewers find the relevant passage for each requirement, then record their own decision.

## Features

- You supply the requirements list; nothing is built in as a "standard"
- Shows the matching passage and line number, or **Not found**
- Separates a full phrase match from a weaker similar-words match
- Warns when a passage contains "not", "no", "without" or "to be announced"
- Reviewer decision and note for every requirement
- CSV export and print
- Optional second opinion from a model on your own computer

## Offline and private

The search runs in your browser with no AI model and no internet. Nothing is uploaded or saved. The page's Content Security Policy allows it to contact only `127.0.0.1:11434` (Ollama on your computer).

## Use it

1. Open `index.html`.
2. Paste or open your requirements list and the syllabus text ([example files](examples)).
3. Press **Check syllabus**, read each passage, and choose a decision.
4. Download the CSV before closing the page.

Requirement lines look like this:

```
Late submission policy | late work, late penalty
```

The words after `|` are other wordings that also count as a phrase match. Adding them is the best way to improve results.

## Optional local AI model

1. Install [Ollama](https://ollama.com) and download a text model, for example `ollama pull qwen3:4b` (about 2.5 GB, needs internet once; [Apache 2.0 licence](https://huggingface.co/Qwen/Qwen3-8B)). Other models have their own licences.
2. Set the environment variable `OLLAMA_NO_CLOUD=1` and restart Ollama.
3. Serve this folder, then open <http://127.0.0.1:8000>:

```
python -m http.server 8000 --bind 127.0.0.1
```

4. In the report, open the local AI section and press **Find my models**.

The model receives the whole syllabus in parts of about 6,000 characters. A suggestion is shown only if the words it quotes are really in the passage it names. This stops invented quotes, not wrong judgements. It may be slow without a graphics card.

## How matching works

The syllabus is split into passages: each paragraph with its heading. Text is lower-cased and lightly stemmed.

- **Phrase found:** the requirement line, or one of your other wordings, appears as whole words.
- **Similar words only:** one passage holds at least half of the requirement's important words (weighted so that rarer words count more, and at least two words when there are two or more).
- **Not found:** neither of these.

## Limits

- "Found" does not mean met. The tool cannot judge quality, completeness or negation; it only warns about some negative words.
- Different wording is missed unless you list it. Always check "Not found" yourself.
- The accuracy of the matching and of any model has not been measured.
- Built for English.
- Reads pasted text and `.txt` or `.md` files, not Word or PDF files. Copied tables may lose their layout.
- Decisions are not saved. Export before you close the page.

## Run the tests

Needs [Node.js](https://nodejs.org) 20 or newer.

```
node --test
```

## Ideas for contributions

- Read `.docx` files
- Check several syllabuses at once
- Save and reload a review

## License

[MIT](LICENSE)
