# Music Discovery catalog — sources and licence

`works.json` lists works whose pages exist on the International Music Score Library Project
(IMSLP, https://imslp.org). Each entry's `key` is the exact IMSLP page title; the score itself is
opened on IMSLP (https://imslp.org/wiki/<key>), where IMSLP shows its licence and copyright
information for every file. The app never downloads score files itself.

## What comes from IMSLP (CC BY-SA 4.0)

Page titles, composer names, birth/death years and nationality, year of composition, opus or
catalogue number, instrumentation text and musical period, read through IMSLP's MediaWiki API
(`api.php`). IMSLP site content is licensed under Creative Commons Attribution-ShareAlike 4.0.

`difficulty.source = "IMSLP_COMMUNITY"` marks levels taken from the IMSLP Difficulty Project
(organ list; community votes, `votes` = number of votes; CC BY-SA 4.0). These are a static snapshot
taken on 2026-11-27.

## What is an estimate (curated for this app)

Everything else is a curated estimate and is labelled as such in the data:

- `difficulty.source = "CURATED_ESTIMATE"`: difficulty on the IMSLP organ scale (1 = RCM
  preparatory, 2–11 = RCM grades 1–10, 12 = ARCT, 15 = hardest).
- `popularity`, `durationMinutes`, `barsEstimate` (null for collections) and `tags`.
- `transcription` (works not written for the organ): feasibility, reasons and suggested approach.
  `estimated = true` unless IMSLP lists an organ arrangement (category "For organ (arr)" or a
  "For Organ" file section), in which case `existingOrganArrangement = true`.

## Copyright

The catalog favours composers whose works are public domain in the EU, Canada and the US, but
public-domain status depends on the country and on the edition or arrangement: always check the
copyright notes on the IMSLP page before downloading.

Rebuild: `tools/catalog/README.md`.
