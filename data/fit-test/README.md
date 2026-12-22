# Do these two tees fit the same?

1. Pick about five tees you own. Include some you love and some you don't.
2. Lay each one flat and smooth it out without stretching it.
   - Chest: straight across, armpit to armpit.
   - Length: from the top of the shoulder, right by the collar, down to the hem.
3. Measure everything twice.
4. Then try them on. For each pair, answer: "Going only by fit, not looks or
   fabric, do these two fit me the same?" Yes, no, or unsure.

Answer before anyone tells you what the measurements say.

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

It lists any rows it couldn't use, shows how often our limits agree with the testers, and
suggests better limits from the first half of testers, checked on the second half.

**It passes** when the second half agrees at least 80% overall, and at least 70% for both
"same" and "different". Otherwise a tool that always said "different" could pass, since most
pairs won't match.
