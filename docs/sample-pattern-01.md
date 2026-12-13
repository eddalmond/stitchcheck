# Sample Pattern 01 — Golden File

**Source:** Real pattern supplied by Emma, 2026-12-13. Verbatim.
**Dialect:** US (`sc`, `inc`, `dec`, `MR`).
**Verified:** All 24 reconstructible lines reconcile arithmetically. Hand-checked.

---

## Verbatim text

```
Panels (make 2):
Row 1: In MC, ch 8, starting in 2nd ch from hook, sc in each ch (7 sts), ch 1, turn.

Row 2: Inc twice, sc 3, inc twice (11 sts), ch 1, turn.

Row 3: Inc twice, sc 7, inc twice (15 sts), ch 1, turn.

Row 4: Inc, sc 13, inc (17 sts), ch 1, turn.

Row 5: Inc, sc 15, inc (19 sts), ch 1, turn.

Row 6: Sc in each st (19 sts), ch 1, turn.

Row 7: Inc, sc 17, inc (21 sts), ch 1, turn.

Rows 8-14: Sc in each st (21 sts), ch 1, turn.

Place a stitch marker in the first and last stitch of row 8.

Row 15: Dec, sc 17, dec (19 sts), ch 1, turn.

Row 16: Sc in each st (19 sts), ch 1, turn.

Row 17: Dec, sc 15, dec (17 sts), ch 1, turn.

Row 18: Dec, sc 13, dec (15 sts), ch 1, turn.

Row 19: Dec twice, sc 7, dec twice (11 sts), ch 1, turn.

Row 20: Dec twice, sc 3, dec twice (7 sts), ch 1, turn.

Row 21: Dec, sc 3, dec (5 sts).

Tie off. Weave ends to the back. Set aside.

Beard (make 1):
Rnd 1: In white, work 6 sc into a MR (6 sts)

Rnd 2: *Inc, sc 2, repeat from * once more (8 sts)

Rnd 3: Sc, inc, sc 3, inc, sc 2 (10 sts)

Rnd 4: Sc, inc in next 3 sts, sc 2, inc in next 3 sts, sc (16 sts)

Rnd 5: Sc 2, inc in next 3 sts, sc 5, inc in next 3 sts, sc 3 (22 sts)

Rnd 6: Sc 3, inc in next 3 sts, sc 9, inc in next 3 sts, sc 4 (28 sts)

Rnd 7: Sc 5, inc in next 3 sts, sc 11, inc in next 3 sts, sc 6 (34 sts)

Rnd 8: Sc in each st (34 sts)

Rnd 9: Sc 7, inc in next 3 sts, sc 14, inc in next 3 sts, sc 7 (40 sts)

Rnds 10-15: Sc in each st (40 sts)

Tie off. Stuff lightly. Flatten the top edge and insert hook into the first st through both layers. Continue to round 16.
```

---

## Hand-verified counts

### Panels — 21 rows, seam-to-seam

| Row | Instruction | Consumes | Produces | Declared | OK |
|---|---|---|---|---|---|
| 1 | ch 8, sc in 2nd ch from hook | 7 (8 chains − 1) | 7 | 7 | ✓ |
| 2 | inc twice, sc 3, inc twice | 2+3+2 = 7 | 4+3+4 = 11 | 11 | ✓ |
| 3 | inc twice, sc 7, inc twice | 2+7+2 = 11 | 4+7+4 = 15 | 15 | ✓ |
| 4 | inc, sc 13, inc | 1+13+1 = 15 | 2+13+2 = 17 | 17 | ✓ |
| 5 | inc, sc 15, inc | 1+15+1 = 17 | 2+15+2 = 19 | 19 | ✓ |
| 6 | sc in each st | 19 | 19 | 19 | ✓ |
| 7 | inc, sc 17, inc | 1+17+1 = 19 | 2+17+2 = 21 | 21 | ✓ |
| 8–14 | sc in each st (×7) | 21 | 21 | 21 | ✓ |
| 15 | dec, sc 17, dec | 2+17+2 = 21 | 1+17+1 = 19 | 19 | ✓ |
| 16 | sc in each st | 19 | 19 | 19 | ✓ |
| 17 | dec, sc 15, dec | 2+15+2 = 19 | 1+15+1 = 17 | 17 | ✓ |
| 18 | dec, sc 13, dec | 2+13+2 = 17 | 1+13+1 = 15 | 15 | ✓ |
| 19 | dec twice, sc 7, dec twice | 4+7+4 = 15 | 2+7+2 = 11 | 11 | ✓ |
| 20 | dec twice, sc 3, dec twice | 4+3+4 = 11 | 2+3+2 = 7 | 7 | ✓ |
| 21 | dec, sc 3, dec | 2+3+2 = 7 | 1+3+1 = 5 | 5 | ✓ |

Width trajectory: 7, 11, 15, 17, 19, 19, 21, ⟨21×7⟩, 19, 19, 17, 15, 11, 7, 5.
Peak 21 at rows 7–14. Symmetric taper bottom. **Shape: pointed panel** (widens 7→21 over 7 rows, holds 8 rows, narrows 21→5 over 7 rows).

### Beard — rounds, magic-ring start

| Rnd | Instruction | Consumes | Produces | Declared | OK |
|---|---|---|---|---|---|
| 1 | 6 sc into a MR | 0 (initial) | 6 | 6 | ✓ |
| 2 | *inc, sc 2* ×2 | 2×(1+2) = 6 | 2×(2+2) = 8 | 8 | ✓ |
| 3 | sc, inc, sc 3, inc, sc 2 | 1+1+3+1+2 = 8 | 1+2+3+2+2 = 10 | 10 | ✓ |
| 4 | sc, inc next 3, sc 2, inc next 3, sc | 1+3+2+3+1 = 10 | 1+6+2+6+1 = 16 | 16 | ✓ |
| 5 | sc 2, inc next 3, sc 5, inc next 3, sc 3 | 2+3+5+3+3 = 16 | 2+6+5+6+3 = 22 | 22 | ✓ |
| 6 | sc 3, inc next 3, sc 9, inc next 3, sc 4 | 3+3+9+3+4 = 22 | 3+6+9+6+4 = 28 | 28 | ✓ |
| 7 | sc 5, inc next 3, sc 11, inc next 3, sc 6 | 5+3+11+3+6 = 28 | 5+6+11+6+6 = 34 | 34 | ✓ |
| 8 | sc in each st | 34 | 34 | 34 | ✓ |
| 9 | sc 7, inc next 3, sc 14, inc next 3, sc 7 | 7+3+14+3+7 = 34 | 7+6+14+6+7 = 40 | 40 | ✓ |
| 10–15 | sc in each st (×6) | 40 | 40 | 40 | ✓ |

Width trajectory: 6, 8, 10, 16, 22, 28, 34, 34, 40, ⟨40×6⟩.
**Shape: mushroom / dome.** Widens monotonically, plateaus at 40.

### Rnd 16+ — CR010
`Flatten the top edge and insert hook into the first st through both layers. Continue to round 16.`
Geometry changes to working through two layers. **Un-inferable. `CR010`, `computedCount: null`.**

---

## Assertions for the test suite

1. `dialect === 'US'`, basis `detected`.
2. Panel rows 1–21 all `computedCount === declaredCount`, confidence `confirmed`.
3. Beard rounds 1–15 all match, confidence `confirmed`.
4. `Rows 8-14` expands to **7** `RowReport`s, all width 21.
5. `Rnds 10-15` expands to **6** `RowReport`s, all width 40.
6. Prose lines (`Tie off.`, `Set aside.`, `Place a stitch marker...`) appear as `skipped`, **not errors**.
7. `Inc twice` parses as **2 × inc** (consume 2, produce 4) — not one inc.
8. `Dec twice` parses as **2 × dec** (consume 4, produce 2).
9. `inc in next 3 sts` parses as **3 × inc** (consume 3, produce 6).
10. `*Inc, sc 2, repeat from * once more` parses as **2 × (inc, sc 2)**.
11. `Rnd 1` has `initialWidth === 0` (magic ring), not 1.
12. `Row 1` `ch 8, sc in 2nd ch` yields **7**, not 8.
13. Final declared round 16+ is `unverifiable` / `CR010`.
14. `overall === 'clean'` — a correct pattern must not be flagged.

## Dialect test cases

The detector needs both directions plus the undecidable case.

| Case | Input | Expected |
|---|---|---|
| `sample-pattern-01` | verbatim US | `dialect: 'US'`, basis `detected`, evidence `sc` × heavy |
| `sample-01-uk` | transposed: `sc`→`dc`, `inc`/`dec` unchanged | `dialect: 'UK'` **only if** an unambiguous UK token is added; as a pure transposition → `ambiguous`. See note. |
| `sample-01-ambiguous` | `dc`-only pattern, counts intact | `dialect: 'ambiguous'`, basis `ambiguous`, **no default chosen**, counts still computed |
| `sample-01-mixed` | `sc` and `htr` in the same pattern | basis `detected`, banner flags the conflict |

**Watch this:** the UK transposition of sample 01 is `dc`-heavy with **no `sc`/`hdc`/`ss`** — so it detects as *ambiguous*, not *UK*. That's correct behaviour and a good test of honesty: we genuinely cannot tell that transposition from a US pattern written in `dc`. The test must assert `ambiguous`, not `UK`, or the suite will be asserting something untrue.

## Derived shapes (for renderer expectations)

| Section | Rows | Width range | Silhouette |
|---|---|---|---|
| Panels ×2 | 21 | 7 → 21 → 5 | Pointed / leaf |
| Beard | 15 | 6 → 40 | Mushroom / dome |
