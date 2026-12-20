# Leela knowledge and contextual monk preview

The approved 72-card deck remains unchanged. SVG lotus emblems and a restrained
chakra/plane accent add an encounter layer; the existing fixed-size reverse
provides understanding, and the familiar monk portrait opens exploration.
The eighth row uses a distinct radiating circle, labelled “Beyond the chakras”.
The emblems are simplified contemporary symbols, not copies of ritual diagrams;
colours are a modern visual convention.

`data/leela-knowledge.json` contains eight row records, original tile-to-plane
relationships, source classifications, the central axis and the Tile 32 example.
The catalogue builder merges them with the existing identities, Sanskrit labels,
reference transitions and editorial summaries. `Domain.StateView.BoardContext`
validates serpentine positions, central-column membership and arithmetic reduction.
No movement, casting, wormhole endpoint, artwork, diary convention or koan text is
rewritten. Tile 32 is row 4 / column 5, Anahata, with a green accent and 3 + 2 = 5.
Symbolism sections appear only for supported central-axis information; other
squares do not receive invented numerology.

The reverse orders header, state, traditional framework, chakra/plane relationship,
supported symbolism, transitions, contemporary inquiry, provenance, optional saved
AI interpretation and the existing diary reflection form. Traditional context,
original editorial synthesis and AI-generated personal readings have separate
labels. Text scrolls inside the original card dimensions.

## Monk and diary

The preview-only authenticated `GET /monk` returns the selected persona’s latest
100 saved exchanges; `?before=ID` retrieves earlier exchanges. `POST /monk` retains
the existing scene/question contract and saves successful exchanges. Structured
scene fields include `personaId`, `view` (tile, binary casting pair, changing lines,
role, event and originating screen), and recent conversation. A compact eight-row
framework and central-axis reference support board questions in dialogue. `draftPersona: true`
uses unsaved creation context without attaching it to an existing diary.

The pure `Domain.StateView.monkPageReferences` resolves canonical tile metadata,
Judgment, Image, line texts, trigrams, resulting and nuclear hexagrams from the
page selection. Recorded persona/profile and casting facts remain server-owned.
The page selection is explicitly untrusted and cannot change game state.
Selection mismatches fail before a provider call. Private diary prose is excluded;
existing account AI consent remains required. Provider storage stays disabled.
Answers default to concise inquiry but may go deeper when requested; speculative
connections and generated reflections must not be presented as ancient teachings
or predictions.

A new additive `monk_exchanges` table belongs to personas through a cascading
foreign key. All reads/writes verify player ownership. Conversation is independent
of journey revisions and never consumes a move. The UI can copy a chosen answer,
with its question, context and AI label, into the existing persona diary. Diary
bookmarks, editing and exports remain the existing implementation. Dialogue
preserves the originating route, fields, card face, reverse scroll and suspended
state-view dialog. Returning to a previous encounter never moves the player.

## Sources and limits

Sources were reviewed on 20 December 2026. Only original summaries are added;
Johari’s copyrighted commentary and historical board images are not imported.

- [Harish Johari, The Yoga of Snakes and Arrows, 2007, publisher page](https://www.simonandschuster.com/books/The-Yoga-of-Snakes-and-Arrows/Harish-Johari/9781594771781): edition identity and authorized sample; reissue of Leela: The Game of Self-Knowledge.
- [Sanatan Society, Leela](https://www.sanatansociety.com/hinduism_books/hb_leela_karma.htm) and [edition contents](https://www.sanatansociety.com/hinduism_books/hb_leela_karma_contents.htm): seven chakra planes, a plane beyond and the eight chapter headings. Preview wording for rows 5, 6 and 8 is contemporary.
- [Jacob Schmidt-Madsen, Games of Knowledge: Jain Bāzī, 2021, p. 18](https://www.soas.ac.uk/sites/default/files/2022-11/Centre%20of%20Jaina%20Studies%20Newsletter%20Issue%2016%20-%20June%202021.pdf): historical variants and possible subtle-body antecedents. The Johari framework is not presented as an established original Vedic prescription.
- [Mahar Loka, square 32, secondary cross-check](https://leela-online.com/en/board/cell/mahar_loka): heart plane, balance and central axis. The original summary avoids importing its commentary or physiological claims.
- Existing binary-keyed 64-hexagram / eight-trigram corpus: received Chinese and James Legge’s public-domain translation, with existing provenance. No scripture quotation is added without its Chinese source.

The original Sanskrit labels and English card titles remain intact. A full
edition-by-edition Sanskrit/diacritic collation and independent verification of
all individual traditional teachings remain open. Per-tile provenance exposes
that limit; existing editorial summaries are not upgraded to historical evidence.
The arithmetic central-axis reduction is directly verifiable and is not assigned
an invented spiritual prescription.

The brief assumes an existing one-move-per-day restriction. This checkout instead
explicitly tests that same-day recasting is allowed. Timing behaviour is preserved
pending clarification; this iteration adds no daily pressure or rewards.

## Validation and release

- `cabal test`, with both persona and admin suites enabled against isolated schemas
  in a disposable loopback PostgreSQL cluster.
- New pure catalogue and authenticated HTTP checks cover row/column metadata,
  provenance, canonical bilingual context, stale persona denial, persistence and
  cross-persona/account isolation with an offline fixture provider.
- Existing Node contracts and artwork checks; 14 Bookshop tests.
- New Playwright flow covers Tile 32, unchanged dimensions, vertical gestures,
  context capture, saved dialogue reload, copying to diary, personal edits,
  originating face/scroll restoration and state-dialog restoration.
- Existing preview and vortex browser regressions cover casting/movement, koan,
  persona creation, diary, wormholes and responsive layouts. Viewports include
  320×568, 375×667, 667×375 and 1280×900. Physical iPhone/Safari testing remains a
  hardware acceptance step. Local provider checks use labelled fixtures.

Deployment target is only the isolated Railway `preview-web` service
`4692de8c-ae09-4b9e-bc31-2ee59b42a3a2`, environment
`6d5b544b-787a-44d8-873d-d552d31b8f2e`, project
`f5a511df-eea7-407c-97f0-63d39b0e950f`, exposed at
`https://leela.day/preview`. The previous healthy application pin is
`f8161d1c5c7a63ec7760d9450ff5ed10c2dce480`, deployment
`1b8dc14b-0da6-4bf1-a422-cc9cf5310f4c`. The additive table can remain on rollback;
no activity reset or production change is needed.
