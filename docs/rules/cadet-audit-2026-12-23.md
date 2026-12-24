# Cadet rules audit: Readiness Hub v2 (commit 8801023) against CAP publications as of 23 Dec 2026

Nothing in the repo was changed.

**How sources were read**
- Read directly (PDF text or image): CAPR 60-1, 60-2, 70-1, 39-2, ICL 26-13, the Super Chart, the QCUA 2027 PDF, CAPP 60-11, 60-32, 60-34, 60-40 and 60-50.
- gocivilairpatrol.com web pages came through a summarising fetch tool. Spot-check any wording you plan to quote.
- "Catalog" means the national eServices task tables embedded in the repo (`server/src/seed/configTables.ts`, 29 Aug 2026 extract).

**Bottom line:** grades, award names, 56-day time in grade, the 80% pass mark and the 180-day fitness window are right. The READY verdict is not safe to act on for these groups:
1. Cadets working on Eaker can never show READY.
2. Cadets working on Achievement 10 or 11 can show READY without the required aerospace test.
3. Cadets working on Achievements 10-16 get SDA writing credit from one old paper.
4. Cadets 18+ with lapsed Cadet Protection training can show READY, though they are barred from promoting.
5. New cadets are told to wait 56 days for Achievement 1, which has no wait.

QCUA is also one criterion and one eligibility rule behind.

**Sources**
- R60-1 = CAPR 60-1, 18 Aug 2025: https://www.gocivilairpatrol.com/media/cms/R_601_D19B3E261AA1D.pdf
- R60-2 = CAPR 60-2 Cadet Protection, 18 Aug 2025, ICL 26-13 incorporated: https://www.gocivilairpatrol.com/media/cms/R_602_7BA77F9A739A6.pdf
- Chart = CAPVA 60-100 Super Chart, May 2025: https://www.gocivilairpatrol.com/media/cms/VA_60100_2_lettersize_sheets_461CB93C47D10.pdf
- QCUA27 = 2027 criteria: https://www.gocivilairpatrol.com/media/cms/QCUA_2027_Criteria_e6778aa7c5491.pdf
- R39-2 = CAPR 39-2, 18 Aug 2025, ICL 26-05: https://www.gocivilairpatrol.com/media/cms/R039_002_A74FDA9552C2D.pdf
- R70-1 = CAPR 70-1, 31 Mar 2020, ICL 25-03: https://www.gocivilairpatrol.com/media/cms/R_701_with_ICL_2008_Incorporated_1AE7DBFB50E71.pdf
- P60-11, Jun 2026: https://www.gocivilairpatrol.com/media/cms/P_6011_919C5849F2A2E.pdf
- P60-32 SDA Guide, May 2023: https://www.gocivilairpatrol.com/media/cms/CAPP_6032_SDA_2018_F36F151B306A5.pdf
- P60-34 drill tests, Sep 2024: https://www.gocivilairpatrol.com/media/cms/CAPP_6034_Sept_24_3e0cc652c818b.pdf
- P60-40 O-flights, Oct 2018: https://www.gocivilairpatrol.com/media/cms/CAPP_6040__Combined_25335CF1C1F18.pdf
- P60-50 fitness, Apr 2026: https://www.gocivilairpatrol.com/media/cms/P060_050_Feb_2018_31F2689C8536C.pdf
- Ranks: https://www.gocivilairpatrol.com/ranks

Code short names: `json` = server/src/domain/constants/v1-constants.json; `cadet` = server/src/domain/cadet.ts; `gen` = server/src/reports/generators.ts; `help` = server/src/reports/helpers.ts; `const` = server/src/domain/constants/cadetConstants.ts.

IDs are CadetAchvID. Public numbers skip the milestones, so ID 12 is Achievement 10.

## A. Rule table

### Promotion engine: wrong or outdated

| Rule | Code | Current rule | Verdict | Fix |
|---|---|---|---|---|
| Eaker leadership | json:1040 requires `leadershipTest`. No task is mapped for ID 20, so it cannot complete unless a stray CadetAchv score exists | Speech and essay only, no exam. R60-1 Table 5.1, 5.4.3; Chart; catalog path 50 | WRONG | Remove `leadershipTest` from ID 20 |
| Aerospace, Achievements 10 and 11 | json:936, 949 have no `aerospaceTest`; json:1355 maps Journey of Flight only for 9, 14, 15, 16 | Ach 10 = JoF ch 2, 9, 10. Ach 11 = ch 3, 18, 19. Chart; R60-1 5.3.2 | OUTDATED | Add `aerospaceTest` to IDs 12 and 13; map 12 to task 395 and 13 to 396. IDs are in the catalog as "Journey of Flight Test 2" and "3"; the pairing is my inference from the required order |
| SDA writing | cadet:536: any one of tasks 384-391 satisfies every achievement | One document per achievement, no type repeated. R60-1 5.4.4.2; P60-32 ch 3 | WRONG | Require completed count >= the SDA ordinal (Ach 9 = 1, 10 = 2, ... 16 = 8). Count method is mine |
| Cadet Protection gate, 18+ | Not in the promotion engine | Cadets not trained before 18, or not refreshed every 12 months, are "prohibited from promoting". R60-2 3.2.3 | WRONG | Block READY when age >= 18 and training is not current |
| Achievement 1 time in grade | Waived at cadet:375, but READY gates on raw TIG at cadet:785-795. timeSensitive.ts:34-48 and the stored facts in compute.ts repeat it | "Immediately upon joining." R60-1 5.6.2.1 | WRONG | Use the requirement's completed flag, not raw TIG, in all three places |
| Spaatz time in grade | Same defect | Immediately on earning Eaker. R60-1 5.6.2.2 | WRONG | Same fix |
| Accelerated promotions | Not modelled | 28 days with JROTC, ROTC or academy credit. R60-1 5.6.2.3 | WRONG for those cadets | Use 28 days when task 324 "Accelerated Promotion Waiver" is complete |
| Leadership test, either/or | cadet:424 counts only Cadet Interactive tasks (json:1238) or legacy LeadLab columns | Module OR chapter test. R60-1 5.4.1. Catalog pairs 326/327, 331/332, 342/343, 350/351, 355/356, 360/361, 365/366, 370/371, 382/383, 402/403, 408/409 | WRONG logic; number affected UNVERIFIED | Accept either task in each pair |
| Cadet Welcome Course | Task 325 is buried inside "Leadership Test" for Ach 1. A legacy score skips it; Welcome plus a written test shows "1/2" | Separate requirement. R60-1 5.5.1; Chart | WRONG | New key `cadetWelcomeCourse` = 325; leadership = 326 or 327 |
| Drill pass mark | cadet:480: any score above 0 passes | Raw score minimums: Ach1 11/15, 2 11/15, 3 9/12, Wright 16/20, 4 4/5, 5 16/21, 6 4/5, 7 16/20, 8 13/17. P60-34 | WRONG | Per-achievement minimums |
| Fitness activity | Not modelled | One 45-minute activity per achievement from Ach 2 up to and including Eaker. R60-1 5.4.5.3-4; Chart | WRONG (omitted) | I found no catalog task for it. Show as "confirm with your unit" |
| HFZ exceptions | Not modelled | Cat II one-time 90-day extension; 30-day weather extension; Cat III partial pass; Cat IV exempt. R60-1 3.2.2, 5.4.5.5-6 | WRONG for those cadets | Do not call it "lapsed" outright; add "unless extended or medically exempt" |
| HFZ chip at Spaatz | web shared.ts:144 flags HFZ for a cadet whose next award is Spaatz | Spaatz uses the USAFA fitness test, not HFZ. R60-1 5.8.5.2; Chart | WRONG | Skip HFZ when next ID = 21 |
| Oath and active participation | Excluded from READY (cadet:762) | Both required. R60-1 5.2.3, 3.4.1.1 | Design gap | Label it "Requirements done, commander to confirm", or gate on them |
| Spaatz oath, uniform, expectations | json:1053 requires them | Catalog path 51 holds only the four exams (445-448). R60-1 5.8.1: Eaker, current member, unit and wing approval | UNVERIFIED; may block READY forever | Show as notes, not gates, until checked |
| Honor credit fallback | cadet:721-739 needs an aerospace module and test everywhere | Ach 1 = leadership test + module. Ach 9-11 = leadership test + module + JoF test. None in Phase IV. R60-1 5.4.1.4; https://www.gocivilairpatrol.com/programs/cadets/stripes-to-diamonds/honorcredit/ | WRONG for Ach 1; Phase IV should read "Not available" | Rule per phase; stop evaluating IDs 15-19 |
| Honor credits in Aerospace report | gen, `generateAerospaceEducationReport`: counts aerospace module + test only | Needs leadership items too. Same source | WRONG | Use the honor-credit function |

### Promotion engine: correct

| Rule | Code | Source |
|---|---|---|
| 56 days between achievements, run from approval date | json:759, cadet:890 | R60-1 5.6.2, 5.2.1 |
| 80% minimum | json:760 | R60-1 5.4.1.1, 5.4.1.3 |
| Attempt within 180 days for Ach 1-3; HFZ attained within 180 days from Wright Brothers | cadet:163, const:94 | R60-1 5.4.5.3-4; Chart |
| Exam chapters: Wright 1-3, Mitchell 4-8 + AD 1-7, Earhart 9-11, Spaatz 1-16 + JoF | json:780-791 | R60-1 Table 5.1; Chart |
| Aerospace Dimensions 1-7 to Ach 2-8, and titles | json:1333 | Chart; catalog |
| Encampment for Mitchell; Wingman Course for Ach 1; Ach 8 speech + essay; no character item at milestones; no uniform at Ach 1 | json:802+ | R60-1 5.5.2, 5.4.6.1, 5.4.3, 3.1.6.1; Chart |
| Feedback once per phase, checked at the milestone | json:1214 | R60-1 5.7.1; catalog |
| Leadership academy for Eaker | cadet:219, 632 | R60-1 5.5.3. Label is narrow: ROTC, academy or approved programs also count. Rename "Leadership academy (COS, RCLS or approved equivalent)" |

Wording: "HFZ attempted" should be "CPFT attempted"; "HFZ passed" should be "HFZ attained".

### Names, numbers, phases

| Rule | Code | Current | Verdict | Fix |
|---|---|---|---|---|
| Grades for all 21 IDs | json:599 | Chart; Ranks | CORRECT | None |
| Pioneer names | json:683 | Same, including **Willa Brown at Achievement 10**; 5, 9, 11, 12, 13, 16 unnamed | CORRECT. Closes the vault note's open question; the user-reported table is superseded on 10 | Use full names |
| Milestone "numbers" | cadet:257 and web cadetAchievements.ts:118 fall back to the raw ID | Milestones have no number | WRONG: Mitchell shows as "Achv 10", Earhart "14", Eaker "20", Wright "4" | Return null and show the award name. **Trap:** shared.ts:145 relies on this number for the HFZ chip; switch it to raw ID >= 4 first |
| Current phase | cadet:935 uses the last award earned | A milestone marks completion of its phase. R60-1 5.1 | WRONG/misleading: a C/SSgt shows Phase I | Use the next achievement's phase (inference from 5.1) |
| "Phase V (Spaatz)" | CadetPhaseStrip.tsx:36 | Four phases; Spaatz is the pinnacle. R60-1 5.1, 1.10 | WRONG | Show it as an award after IV |
| Phase names | json:624-657 | Learning, Leadership, Command, Executive. R60-1 Table 1.2 | CORRECT | None |

### Cadet Protection, TLC, ages

| Rule | Code | Current | Verdict | Fix |
|---|---|---|---|---|
| Required at 18, open at 17 | help:263-264 | R60-2 3.2.1, 3.2.3 | CORRECT. 3.2.3 says before the 18th birthday; Attachment 2 says within 60 days of turning 18. Use the stricter | None |
| 12-month renewal | help:133 (365 days) | R60-2 3.2, 3.3 | CORRECT | None |
| Advanced duty list | help:238 | R60-2 3.3.1 | CORRECT, but encampment commanders, commandants of cadets and NCSA directors/deputies are missing | Add a note |
| Advanced holder not in a listed duty | help:266-286 still demands Basic | Advanced renews in lieu of Basic. R60-2 3.2.4 | WRONG: false "overdue", and it feeds the QUA 100% check | Count a current Advanced as satisfying Basic |
| TLC 36 months, two per unit | help:136, gen:707 | R60-1 2.3.2.5 | CORRECT as of 1 Jan 2026 | None |
| TLC units | gen:763 exempts only groups and 000/999 | Applies to cadet and composite squadrons and flights | WRONG: senior squadrons and other HQ units get "Needs TLC" | Exempt senior, wing, region |
| Age 18 / 21 meaning | gen:1224 | Senior membership optional at 18; cadet status ends at 21, then patron if not transferred. R39-2 2.1, 3.2.4.4 | CORRECT | None |
| Age 18 / 21 timing | timeSensitive.ts:100-110: birth year only | n/a | WRONG in effect: today it misses cadets turning 18 in January, and in January it will show 17-year-olds as 18 | Compute "within 180 days" server-side; release only the flag |

### O-flights and encampment

| Rule | Code | Current | Verdict | Fix |
|---|---|---|---|---|
| Powered syllabi 6-10 | gen:971 | P60-40 App. 2. Titles: Ground Handling, Preflight, Takeoff & Landing; Normal Flight Maneuvers; Advanced Flight Maneuvers; Use of Instruments in Flight; Weather | CORRECT | None |
| Glider, balloon | Ignored; such a cadet shows no flight (gen:1021) | Five powered + five glider, unlimited back seat, under 18. P60-11 p.11. Balloon is 11-15, P60-40 | WRONG | Add 1-5 and 11-15; also 75 (front seat, not reimbursed, P60-40 1.7) and 50 (partial glider, R70-1 6.4.3) |
| Age limit | None | Ends on 18th birthday. R70-1 6.4.2; R60-1 8.3.1.1 | WRONG (issue #37) | Show 18+ as closed; military flights still allowed |
| Code 99 = back seat | gen:1016 | Not in current P60-40; only older or unofficial sources | UNVERIFIED | Check WMIRS |
| Encampment report | gen:941-952: any ENCAMP row counts, even undated; ignores task 381 | Credit includes equivalents. R60-1 9.6 | WRONG | Match cadet:602-603 |

### QCUA (code is in gen:1244-1520, not orgStats.ts)

| Rule | Code | Current (QCUA27) | Verdict | Fix |
|---|---|---|---|---|
| Criteria count | 10 | 11. New: 10% of seniors completed QPR training in past 12 months | OUTDATED | Add as manual; "6 of 11" |
| Eligibility | 10 cadets | 10 cadets **and** two members with current TLC | OUTDATED | Add the TLC test |
| Need 6 | gen:1471 | 6 | CORRECT | None |
| 45 / 50 / 25 / 60 / 70 / 70 / 3 | gen:1361-1430 | Same | CORRECT | None |
| Rounding | Math.round before comparing | "45%" | WRONG at the edge: 44.5% passes | Compare the raw fraction |
| Cycle 31 Aug to 31 Aug | gen:1286 | R60-1 6.6.3 | CORRECT | None |
| Onboarding cohort | From 31 Aug 2026 | PDF says 2026; the web page says 2025 | UNVERIFIED | Ask cadets@capnhq.gov. Also exclude cadets still inside their first 8 weeks |
| First flight credit | Any flight row | Not defined | UNVERIFIED | State the assumption |

**Not CAP rules; label them local:** no promotion in 120 days (gen:529), 90-day check-in (web), recent-promotion 30/60 days, 60-day CP warning, TLC grace year, and every score in orgStats.ts (recruiting and retention only). CAP's nearest markers: contact a cadet absent 30 days (R60-1 3.4.2), and review a cadet sustained in grade within 60 days (5.7.3).

**Citation errors:** Cadet Protection is **CAPR 60-2**, not 60-3. The vault note's "correction" is wrong; 60-3 is Cadets at School (21 Aug 2026), and 60-3(I) is Emergency Services. cadetAchievements.ts:129 cites CAPP 60-31; use CAPVA 60-100.

## B. 2025-2026 changes that matter
- **May 2025 Super Chart:** aerospace tied to each achievement, in order. The May 2023 edition is obsolete.
- **CAPR 60-1, 18 Aug 2025:** no Phase IV honor credit; SDA parts in sequence; Wingman Course in person only; TLC credit drops to 36 months on 1 Jan 2026. The ICL page lists no ICL against this edition.
- **CAPR 60-2, 18 Aug 2025:** 12-month refresh from 31 Aug 2025. ICL 26-13 (14 Oct 2026) changes only co-ed supervision and lodging.
- **QCUA 2027:** 11th criterion plus the TLC eligibility rule.
- **CAPP 60-50, Apr 2026:** still HFZ, on "legacy" Presidential Youth Fitness material. The Aug 2026 national briefing lists "Presidential Fitness Award" only as forward-looking: https://www.gocivilairpatrol.com/media/cms/Whats_Happening_in_CP_NatCon_2026_01243a20a1475.pdf
- **No renamed grades or cadet age changes found.** ICL 26-05 does not touch ages.

## C. Verified progression

**Every step:** current member, Cadet Oath, active participation (guide: 4 meetings in 8 weeks), leadership expectations, 8 weeks since the last step (except Ach 1 and Spaatz), uniform after Ach 1. (R60-1 5.2.3, 3.4.1.1, 5.6)

**Fitness:** Ach 1 attempt CPFT. Ach 2-3 one activity + attempt in 180 days. Wright Brothers through Eaker one activity + HFZ in 180 days.

L2L = Learn to Lead, AD = Aerospace Dimensions, JoF = Journey of Flight. "Char" = one character activity.

| ID | Step | Grade | Named for | Leadership | Aerospace | Character / special |
|---|---|---|---|---|---|---|
| 1 | Ach 1 | C/Amn | Maj Gen John F. Curry | L2L 1, drill | None | Wingman Course; Welcome Course |
| 2 | Ach 2 | C/A1C | Gen Hap Arnold | L2L 2, drill | AD 1 | Char |
| 3 | Ach 3 | C/SrA | Col Mary Feik | L2L 3, drill | AD 2 | Char |
| 4 | **Wright Brothers** | C/SSgt | Orville & Wilbur Wright | Exam 1-3, drill | None | Phase I feedback |
| 5 | Ach 4 | C/TSgt | Capt Eddie Rickenbacker | L2L 4, drill | AD 3 | Char |
| 6 | Ach 5 | C/MSgt | Unnamed | L2L 5, drill | AD 4 | Char |
| 7 | Ach 6 | C/SMSgt | Gen Jimmy Doolittle | L2L 6, drill | AD 5 | Char |
| 8 | Ach 7 | C/CMSgt | Dr. Robert H. Goddard | L2L 7, drill | AD 6 | Char |
| 9 | Ach 8 | C/CMSgt | Neil Armstrong | L2L 8, drill, speech, essay | AD 7 | Char |
| 10 | **Billy Mitchell** | C/2d Lt | Brig Gen Billy Mitchell | Exam 4-8 | Exam AD 1-7 | Encampment; Phase II feedback |
| 11 | Ach 9 | C/2d Lt | Unnamed | L2L 9, SDA | JoF 1, 7, 8 | Char |
| 12 | Ach 10 | C/1st Lt | 1st Lt Willa Brown | L2L 10, SDA | JoF 2, 9, 10 | Char |
| 13 | Ach 11 | C/1st Lt | Unnamed | L2L 11, SDA | JoF 3, 18, 19 | Char |
| 14 | **Amelia Earhart** | C/Capt | Amelia Earhart | Exam 9-11 | None | Phase III feedback |
| 15 | Ach 12 | C/Capt | Unnamed | L2L 12, SDA | None | Char |
| 16 | Ach 13 | C/Capt | Unnamed | L2L 13, SDA | None | Char |
| 17 | Ach 14 | C/Maj | Col George Boyd | L2L 14, SDA | JoF 4, 21, 23 | Char |
| 18 | Ach 15 | C/Maj | Dr. Sally Ride | L2L 15, SDA | JoF 5, 24, 25 | Char |
| 19 | Ach 16 | C/Maj | Unnamed | L2L 16, SDA | JoF 6, 26, 27 | Char |
| 20 | **Ira C. Eaker** | C/Lt Col | Gen Ira C. Eaker | Speech, essay | None | Leadership academy; Phase IV feedback |
| 21 | **Carl A. Spaatz** | C/Col | Gen Carl A. Spaatz | Exam 1-16 | JoF exam | Essay exam; USAFA fitness test |

SDA = 8 weeks' staff service, one new writing type, oral presentation, feedback.

**Phase themes (R60-1 Table 1.2):** I Learning (followership, contributing to a team). II Leadership (team leadership). III Command (officership, indirect leadership). IV Executive (leadership in the strategic domain).

**Fastest pace (Chart):** Wright 6 months, Mitchell 18, Earhart 26, Eaker 38.

**HFZ, run plus 2 of 3 (Chart), ages 12/13/14/15/16/17/18+**

| Event | Male | Female |
|---|---|---|
| PACER laps | 23/29/36/42/47/50/54 | 23/25/27/30/32/35/38 |
| Mile | 10:40/9:46/9:22/9:04/8:42/8:22/8:04 | 10:40/10:20/10:09/9:58/9:46/9:34/9:22 |
| Curl-ups | 18/21/24/24/24/24/24 | 18 all |
| Push-ups | 10/12/14/16/18/18/18 | 7 all |
| Sit & reach (in) | 8 all | 10/10/10/12/12/12/12 |

Spaatz: sit-ups M81/F78, push-ups M62/F41, mile M6:29/F7:30. Three attempts maximum, 7 days between; no testing after 21, except a narrow appeal case (R60-1 5.8.9, 5.8.10.4).

**What each step unlocks (official sources only)**
- **Ach 1:** Curry Uniform Voucher, if funded (R60-1 3.1.6.4). Encampment, with permissions; age 12+ for week-long (9.2.4).
- **Encampment:** required to apply for any NCSA, no waivers: https://www.gocivilairpatrol.com/programs/cadets/activities/national-cadet-special-activities
- **C/MSgt + encampment:** RCLS (R60-1 8.4.5.2).
- **Mitchell:** may enlist in the Air Force at E-3; Civic Leadership Academy; 2d Lt as a senior member at 21 (Chart). Cadet Officer School at 16+: https://www.gocivilairpatrol.com/programs/cadets/activities/national-cadet-special-activities/explore-the-ncsas/cadet-officer-school. Academic scholarships; 2027 window closes 15 Jan 2027, noon Central: https://www.gocivilairpatrol.com/programs/cadets/cadetinvest/scholarships
- **Earhart:** IACE, ages 18-20, encampment and current Cadet Protection: https://www.gocivilairpatrol.com/IACE. 1st Lt at 21 (Chart).
- **Spaatz:** Capt at 21 (Chart).
- **Wright Brothers, Eaker:** no benefit listed. Do not invent one.

## D. Could not verify

| Item | Where to check |
|---|---|
| Whether chapter tests taken in Absorb also fill the LeadLab columns (sizes the leadership bug) | One cadet who tested instead of using Cadet Interactive: compare tasks 327-409 with CadetAchv |
| How extensions and Cat III/IV appear in CadetHFZInformation | CAP Health or Promotions app, one known case |
| Whether Spaatz oath/uniform tasks (513-515, 535) are ever credited | A recent Spaatz cadet's record |
| O-flight code 99, and whether back seat counts for QCUA | WMIRS help; eServices QCUA Details |
| QCUA onboarding start (2025 or 2026) | cadets@capnhq.gov |
| Whether eServices blocks 18+ promotions for lapsed CP | Promotions app |
| SDA presentation length: R60-1 5.4.4.3 says 5-10 min, P60-32 says 10-15 | cadets@capnhq.gov; show the regulation until answered |
| Cadets who did Aerospace Dimensions out of order before May 2025 may show false gaps | Sample records. eServices still accepts any one of the seven, so a count check may be fairer (my suggestion) |

I did not audit the GLR Quality Unit Award or ES age gates.

**For whoever fixes this:** `v1-constants.json` is described as a mechanical extraction, so corrections probably belong in an override layer with citations. `cadet.test.ts:392` asserts [325, 326] for Achievement 1 and will need updating.
