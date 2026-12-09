# One Ton Can Drive: Ben's checklist

Tick things off as you go. Claude helps with every step marked 🤖.

## Phase 5: real data and practice (now until about December 12)

**Website checks**
- [ ] Test the How it works page: two test bins and "Test Food Bank" in Config, then check on your phone.
- [ ] Then put the real food bank in Config: type TABLE's name, exactly as you want it shown, into **food_bank**. Clear the test bins from **bin_locations**.

**People to ask**
- [ ] Faculty advisor: a one-line email confirming full names are OK, so there's a written record (she already said yes in person).
- [ ] Faculty advisor: can the club use the Upper School faculty and staff names? (Until then, teachers can't log cans.)
- [ ] Faculty advisor: how should money donations be collected? (Probably a Veracross fundraiser link. The "Give money" page waits for the answer.)
- [ ] Learning Commons: send the slideshow email. 🤖 Draft ready on request.
- [ ] Facilities: where the bins go. When you know, type them into **bin_locations**, one per line.
- [ ] Technology office: wait for the answer about the first-donation email and the spam filter.

**Practice runs**
- [ ] Practice run 1: 5 to 10 students, a real bin, the printed sign, and their own phones. 🤖 Checklist before you schedule it.
- [ ] Fix anything it finds. 🤖
- [ ] Teach one other club member to fix a row in the Sheet (change cans, add a note, tick "reviewed"). 🤖 One-page guide.
- [ ] Practice run 2, with no new problems.

## Phase 6: freeze (mid December, before break)

**Config tab**
- [ ] **start_date** → 2027-01-19 (practice-run donations then stop counting by themselves)
- [ ] **end_date** → 2027-03-04, unless the club extends
- [ ] **goal_lb** 2000, **milestones** 500, 1000, 1500, 2000, **pounds_per_can** 1
- [ ] **full_names** TRUE
- [ ] **first_email** TRUE only if the technology office said yes
- [ ] **bin_locations** and **food_bank** filled in

**Sheet**
- [ ] Archive the practice-run donations (never delete). 🤖
- [ ] Contests tab: one row per contest with dates, who's in it, and its prize. These can also be added during the drive.

**Printing and people**
- [ ] One sign per box (`node tools/make-qr.js CLUBCODE` makes `reference/signs/qr-sign.pdf`, with the club code inside; never upload it), plus posters
- [ ] Hallway screenshot routine: who takes it, which day, and how it gets to the Learning Commons
- [ ] Everyone in the club knows their January job before break
- [ ] From now on: bug fixes only, no new features

## During the drive (January 19 to March 4)

- [ ] Every morning: check red (flagged) rows in Donations and tick "reviewed"
- [ ] Every week: screenshot the hallway screen (leaderboard.html?tv=1) and send it
- [ ] Add or update contests in the Contests tab as they're announced
- [ ] After TABLE weighs the first pickup: correct **pounds_per_can** if needed
- [ ] Watch the pace line on the leaderboard
