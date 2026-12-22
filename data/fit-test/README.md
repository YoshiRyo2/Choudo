# Do these two tees fit the same?

**Answer first, measure second.** Once you've seen the numbers, it's hard not to
let them sway you.

1. Pick about five tees you own. Include some you love and some you don't.
2. Try them on. For each pair, answer: "Going only by fit, not looks or fabric,
   do these two fit me the same?" Yes, no, or unsure. Write your answers down,
   and don't change them later.
3. Now lay each tee flat and smooth it out without stretching it. Measure to the
   nearest half centimeter or quarter inch.
   - Chest: straight across, armpit to armpit.
   - Length: from the top of the shoulder, right by the collar, down to the hem.
4. Measure everything a second time, without looking at your first numbers.

---

## For Ryo and Derek

This checks our matching rules (`app/src/domain/match/rules.ts`) against real people.

- Give each tester a code (`T01`, `T02`, ...). **Don't put names in these files**; they're
  committed to the repo.
- Put measurements in `tees.csv`, one row per tee. `unit` is `cm` or `in`.
- Put answers in `pairs.csv`, one row per pair. Five tees make ten pairs. Spell tee names
  exactly as in `tees.csv`.

```
tees.csv    T01,blue uniqlo,cm,54,54.5,71,71
pairs.csv   T01,blue uniqlo,grey gildan,yes
```

Then, from `app/`:

```bash
npm run fit-test
```

It lists any rows to fix, suggests limits using the first half of testers, checks them on the
second half, and prints a verdict: **PASS**, **NOT YET** or **CAN'T TELL**.

Passing takes at least 80% agreement overall, and at least 70% for both "same" and
"different". Otherwise a tool that always said "different" could pass, since most pairs won't
match. Ten testers is a small test, so if a number lands within about 10 points of its bar,
ask more people before deciding.

The test only checks the limit for showing a match (`CLOSE`). If you change it, choose
`VERY_CLOSE` again too, and keep it the tighter of the two.
