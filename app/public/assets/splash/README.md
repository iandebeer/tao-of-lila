# Splash artwork

`dao-of-leela.png` is the approved 1024 × 1536 PNG supplied in
`Dao-of-Leela-Codex-Kit.zip` as `splash-reference/art.png`. It is copied byte for
byte and displayed at its native 2:3 aspect ratio, without cropping, regeneration,
or baked-in controls. Info and the decorative yin-yang are separate equal-sized
44px UI marks. The sign-in/registration panel overlays the lower composition.
The intact reference kit is preserved under `docs/codex-kit/`.

The earlier 1254 × 1254
`a_richly_detailed_ornate_fantasy_chinese_taoist_i.png` is retained as a legacy
approved asset and is no longer used by the journey splash. Its baked-in artwork
and wording have not been edited. No existing asset filenames were migrated.


Browser delivery now uses the supplied 480/960px WebPs under `/assets/deck/splash/`
through `journey/deck-assets.json`. Retained PNGs are not a browser fallback, and
the preview Docker build omits them from its final public tree. The artwork is
unchanged; HTML still supplies the accessible heading and separate corner UI.
