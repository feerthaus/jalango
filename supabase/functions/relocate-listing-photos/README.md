# relocate-listing-photos (one-off, finished)

P1 privacy, 29 Nov 2026: moved the 10 old listing photos from `<user_id>/…` to
`listing/<listing_id>/<uuid>.jpg` (dry → copy → app check → cleanup). Result:
10 moved, 10 old files removed, 0 failed; all 15 listing photos served by the
API proxy.

`index.ts` here is the code that ran. In production the function was then
redeployed as disabled (answers 410 to everything). The run token was never
committed and has been discarded.
