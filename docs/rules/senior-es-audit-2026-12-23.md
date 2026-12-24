# Senior and ES rules audit, readiness-hub v2, against CAP publications as of 23 Dec 2026

**Bottom line**
- Officer time in grade and E&T levels are right.
- Six things mislead a commander today:
  1. NCO duty gate.
  2. Cadet Protection: a current Advanced course is ignored.
  3. ES team counts: one person can be a whole team.
  4. ES either/or prerequisites.
  5. TLC flags on units the rule does not cover.
  6. Track/duty name matching.
- Safety education and commander terms are not modelled at all.

**How checked**
- I read the regulation PDFs as text.
- I ran the app's own functions on made-up members, from a script outside the repo. No repo changes.
- "CAPWATCH table" means the catalogue embedded in `server/src/seed/configTables.ts` (29 Aug 2026 extract, no members).
- I also read one vault note outside your list, `CAPWATCH Data Model.md`. Only the SafetyBriefings file names below rest on it.

**Sources** (prefix `https://www.gocivilairpatrol.com/media/cms/` unless a full URL is given)

| Key | Publication, date | File |
|---|---|---|
| 35-5 | CAPR 35-5, 22 Nov 2016, with ICL 19-08 and ICL 20-04 | R_355_D1A3C2A66AF7A.pdf |
| 40-1 | CAPR 40-1, 24 May 2021, with ICL 26-07 (11 May 2026) | R_401_2DBE51D881DDE.pdf |
| 60-2 | CAPR 60-2 Cadet Protection, 18 Aug 2025, ICL 26-13 (14 Oct 2026) | R_602_7BA77F9A739A6.pdf |
| 60-1 | CAPR 60-1, 18 Aug 2025 | R_601_D19B3E261AA1D.pdf |
| 60-3(I) | ES regulation, 26 Dec 2012, still current | R060_003_075A4369FBA8E.pdf |
| 30-1 | CAPR 30-1, 13 Jan 2020, with ICL 26-12 (15 Sep 2026) and ICL 24-07 | CAPR_301_473d4bd943e0a.pdf |
| P30-1 | CAPP 30-1 duty titles, 8 Oct 2026 | P_301_482AFDA40CDF8.pdf |
| 35-1 | CAPR 35-1, 4 Jun 2015, ICL 24-03 | R035_001_88C55F858019C.pdf |
| 39-2 | CAPR 39-2, 18 Aug 2025, ICL 26-05 | R039_002_A74FDA9552C2D.pdf |
| 160-1 | CAPR 160-1, 1 Nov 2019 | R160_001_30_September_Corrected_Cop_DBD1E035A622E.pdf |
| 70-4 | CAPR 70-4 sUAS, 9 Jan 2023 | CAPR_704__09_January_2023_A46DC0CC5CCAA.pdf |
| 100-1 | CAPR 100-1, 6 Apr 2016 | R100_001_162D77B8183A1.pdf |
| GLR2 | GLR Sup 2 to CAPR 39-3 (Quality Unit Award), 26 Dec 2025 | CAPR_393_GLR_Sup_2_22c16e636ce87.pdf |
| MBS | National Mission Base Staff Task Guide with SQTRs, 11 Apr 2005 | Mission_Base_Staff_Task_Guide_D05D81F929EB2.pdf |
| P40-35 | Command track guide, 29 Jun 2026 | CAPP_4035_Command_Track_8abf4af32bdaa.pdf |
| GBD-WS | Ops Quals GBD worksheet printout, 2017 | https://burlingtonnc.cap.gov/media/cms/sqtr_worksheet_gbd_5CA86CAEFCE65.pdf |
| WIWG | Wisconsin Wing prerequisite sheet, 2020 | https://wiwg.cap.gov/media/cms/MBSA_Prerequisites_1_E8C344C084443.pdf |
| DAART | NHQ/NESA fact sheet, 19 Apr 2020 | DAART_Fact_Sheets_5694CC3A3CA9D.pdf |
| QCUA | QCUA 2027 page | https://www.gocivilairpatrol.com/qcua |
| Index / ICLs | | https://www.gocivilairpatrol.com/members/publications/indexes-regulations-and-manuals-1700/ and .../interim-change-letters-1708 |

The regulations index still links an older 30-1 file without ICL 26-12. Use the file above.

## A. Rule table (paths under `server/src/`)

### Promotions and E&T

| Rule | Code | Regulation | Verdict | Fix |
|---|---|---|---|---|
| SM to 2d Lt | promotionRules.ts:33 | 6 months as member, Level I + Level II Part 1 (35-5 fig 2; ICL 20-04) | CORRECT | Under 21 the next grade is FO, not 2d Lt (7.4.1.1, fig 10) |
| 1st Lt 18 mo/L2, Capt 30/L3, Maj 48/L4, Lt Col 60/L5 | :35-41 | fig 2 | CORRECT | Show "also needs age 21, HS diploma, commander recommendation" (2.1.1) |
| TFO time toward 1st Lt, SFO time toward Capt | senior.ts:438, uses RankDate only | Combined time counts (fig 2) | WRONG, undercounts | Note it, or sum prior grade |
| No Lt Col to Col row | promotionRules.ts:42 | Special appointment (1.5.3, 3.2) | CORRECT | none |
| FO to TFO 18/L2, TFO to SFO 30/L3 | :44-45 | fig 10 | CORRECT | FO grades "are not recorded by National Headquarters" (7.1), so data may be absent |
| NCO time and levels 12/24/36/48, L2-L5 | :49-54 | fig 8 | CORRECT | none |
| **NCO duty labels** | TSgt row "Unit NCO" :50; MSgt row "Squadron/Flight NCO" :53 | To MSgt: Squadron/Flight NCO. To SMSgt: NCO Advisor. To CMSgt: Command NCO (fig 9), now Senior Enlisted Leader (30-1 ICL 24-07) | **WRONG**, v2 relabelled the wrong row | :50 "Squadron/Flight NCO"; :53 "NCO Advisor"; :54 "Senior Enlisted Leader". Also senior.ts:411-423, constants.test.ts:181, senior.test.ts:366, MIGRATION-V1.md:24 |
| **NCO duty months 24/36/48 before promotion** | :50-54, senior.ts:459-461 | Members "may only be promoted if selected for the positions"; column is "Minimum Tenure"; "CMSgts will be promoted into key leadership positions" (6.3, fig 9 notes) | **WRONG** (my reading: tenure served after promotion) | Require holding or selection, drop the month gate, add the one-per-unit limits. To be confirmed |
| Duty start date | senior.ts:310, DutyPosition.DateMod | n/a | UNVERIFIED | DateMod may be last edit, not assignment |
| Professional appointments | not modelled | Health services and professional-educator AE officers exempt from E&T after Level II Part 1 (5.2, 5.4.1) | WRONG for them | Add "may qualify by another route" |
| Level 2 percent and tasks left | senior.ts:156-192 sums every group | Members follow one of four paths (40-1 7.1, Atch 4) | LIKELY WRONG | From the CAPWATCH table, Part 1 needs 12 but New path can reach 9, others 10. Filter by path unless eServices auto-credits the rest (check one member) |
| L2 task 37 "Leveraging Diversity and Inclusion" | LEVEL2_TASK_TRACKS | Removed by ICL 26-07 | OUTDATED, harmless | Delete. Level 1 "Equal Opportunity and Nondiscrimination" was still required in the Aug extract; recheck |
| **Duty/track match** | senior.ts:346-348 substring; :364-366 exact | Track 226 is "Recruiting and Retention Officer" (40-1 Table 7.1) | **WRONG** | See D3 |
| COMMANDER needs COMMAND track | DUTY_TO_TRACK_MAP | Command enrollment now requires Level III (P40-35) | OUTDATED | Do not warn below Level III; add SEL |
| Missing track per duty | generators.ts:241-247 | 40-1 7.1.3 "should" for each duty; 35-1 1-2b requires primary duty only, not if already master rated | Too strict | Word as advisory |
| **Fifty-year members** | compute.ts:287, senior.ts:584 omit them | Senior subcategory with full rights (39-2 3.1, 3.3; 35-1 2-1) | **WRONG** | Add FIFTY YEAR to senior scope |
| Month arithmetic | senior.ts:26-30 (30.44 days) | n/a | Up to 2 days late | Use calendar months |

### Cadet Protection and TLC

| Rule | Code | Regulation | Verdict | Fix |
|---|---|---|---|---|
| Renewal 365 days | helpers.ts:133 | Every 12 months, from 31 Aug 2025 (60-2 3.2, 3.3) | CORRECT | none |
| **Advanced renews Basic** | helpers.ts:263-277 looks at Basic only unless duty requires Advanced | Members with Advanced "may renew that credential in lieu of renewing their Basic" (3.2.4) | **WRONG** (test: current Advanced shows overdue) | Use the later of the two dates |
| Who needs Advanced | helpers.ts:217-246 | Commander; deputy commander (group or higher); deputy commander for cadets; chief of staff; director of cadet programs; legal officer; IG; plus encampment commanders, commandants of cadets, NCSA directors and deputies (3.3.1) | CORRECT for duty titles | Note activity roles are not visible |
| New members | :188 "missing" on day 1 | 60 days from joining (3.2.3) | WRONG | Show "due by" until day 60 |
| Cadets 18+ required, 17 eligible | :263-264 | 3.2.1, 3.2.3 | CORRECT | none |
| TLC 36 months | helpers.ts:136 | 36 months from 1 Jan 2026, was 48 (60-1 2.3.2.5.1) | CORRECT | none |
| **TLC two per unit** | generators.ts:707, 763 exempts only groups and 000/999 | "every cadet and composite squadron or flight" (2.3.2.5) | **WRONG** | Exempt senior squadrons, wing and region |

### Emergency Services

| Rule | Code | Regulation | Verdict | Fix |
|---|---|---|---|---|
| **Prerequisites ANDed** | es.ts:630-664, the only path the app uses; the PSC OR case at :421-432 is never called by a route | SQTRs say OR | **WRONG** | See D1 |
| Training courses shown as prerequisites | es.ts:292-304 ignores StepID | Prerequisites come first, then training (60-3(I) 2-3a-c) | **WRONG** (a scanner trainee with GES shows not eligible until IS-100/700) | Use only steps up to "Commander Approval for Prerequisites" |
| Prerequisite must be Active | es.ts:641 | AOBD, GBD and PSC cross-training "need not be current" (MBS, GBD-WS) | WRONG | Accept Expired for those |
| **Ground team 1 GTL + 3 GTM, UDF 2** | esUnit.ts:146-151 | 60-3(I) 1-17b(3) | Numbers CORRECT, **count WRONG** | One person holding GTL+GTM1/2/3 shows "Can field 1 ground team". Count distinct people; GTL cannot also be a GTM |
| **Aircrew 1 pilot + 1 scanner** | esUnit.ts:240-243 | No fixed minimum; "typical" crew is MP, MO, MS; TMP limited to transport, ferry, high bird (1-17) | Count WRONG, threshold is judgement | One person with MP+TMP+MS shows a full crew. Distinct people; TMP alone is not a search crew |
| Single points of failure, section chiefs | :684, :718-722, :421 | n/a | WRONG | A sole pilot with MP+TMP is never flagged; one person counted as 3 chiefs. Distinct people |
| sUAS 1 UASMP + 1 UAST | :304-305 | Two persons, one qualified PIC; the other may be a technician or trainee (70-4 9.1.4) | Stricter than reg, same double count | Relabel, fix count |
| Evaluator: SET + 1 year | es.ts:53-80 | 2-2a(1) | CORRECT | `completed` may reset on renewal; prefer OriginallyAccomplished (inferred). CAPWATCH also lists per-specialty "Skills Evaluator: X" tasks, possibly a better source |
| ICUT evaluator needs comm duty | :74-78 | 100-1 5.2.3, "including cadets" | CORRECT for seniors | es.ts:60 wrongly bars cadets |
| UASMP (257) cannot have evaluators | esConstants.ts:130 | Ops Quals has a "Skills Evaluator: UASMP" task | LIKELY WRONG | Remove 257 |
| Age table | esConstants.ts:117 | Not in 60-3(I). Matches CAPWATCH age tasks T1242 (18) and T1243 (21) | CORRECT except **PSC 21** (no age task; none in MBS or WIWG) | Drop 64, cite "Ops Quals SQTR". Not live today |
| GES test | special case uses task 131 "CAPT 116 ICS 100" | Current CAPT 116 plus OPSEC, plus cadet protection (2-3e). CAPWATCH step uses task **130** | WRONG, not live | 130 + OPSEC 169 |
| VFR Pilot BasicMed or waiver | special case 44 | FAA medical **or** BasicMed (CAPR 70-1 para 4) | WRONG, not live | Remove |
| "N senior member(s) without GES" | esUnit.ts:824 | Counts cadets too | WRONG label | "member(s)" |

### Awards and warnings

| Rule | Code | Source | Verdict | Fix |
|---|---|---|---|---|
| QUA 7 of 10, FY, 15%/10% new levels, no SM over 1 year, GES 50/ICUT 25/Ops 15, VolU 1, Yeager 25, Capt+ 25, encampment 15 | generators.ts:1552-1708 | GLR2 23.1 | CORRECT | Listed "Revision in Progress"; recheck |
| QUA units | :1529 drops cadet squadrons | Cadet squadrons included | **WRONG** | Include |
| QUA cadet protection | :1587-1597 | Exempts first 30 days; also requires inspections and reports on time | WRONG | Add exception; mark admin half manual |
| QUA retention | orgStats.ts:316-322, senior + cadet, estimated, invents 95% when no data | 75% of **senior** members or 5% net growth | WRONG | Seniors only; "no data" |
| QUA groups encampment | :1676 | Groups also need two cadet activities | WRONG for groups | Mark manual |
| "15/10 member threshold" | awardsConstants.ts:33 | Those are the 15%/10% education figures | WRONG label, unused | Delete |
| QCUA | generators.ts:1320, 1360-1472 | 2027 page: 6 of **11**; adds QPR training, 10% of seniors; eligibility also needs two current TLC | OUTDATED | Add both. The page's FAQ still says "6 of 10" |
| findings.ts windows (30/60/90 days), readiness weights and bands | :48-268 | None | House judgement | Never label as regulation |

## B. Changes in 2025-2026 that matter
- **Cadet Protection** (18 Aug 2025): yearly refresh for all adults, Advanced can replace Basic, 60-day limit. ICL 26-13 changed lodging and supervision only.
- **TLC** (1 Jan 2026): 48 to 36 months; On-Demand path; flights included.
- **CAPR 40-1 ICL 26-07** (11 May 2026): diversity modules removed from Levels I, II, IV.
- **CAPR 30-1 ICL 26-12** (15 Sep 2026): new Retention Officer/Director duties; Legal Officer removed from group and squadron charts. ICL 24-07 had already split recruiting from retention and renamed Command NCO to Senior Enlisted Leader. ICL 26-06/26-12 removed Diversity Officer.
- **Command track** (CAPP 40-35, 29 Jun 2026): Level III to enroll; SELs included.
- **ES badges:** CAPR 39-4 (21 Apr 2025) replaced 35-6. Operations and ES track guides reissued Oct 2025.
- **NCO Corps Structure** (Apr 2026): roles only, no new promotion numbers.
- **GLR Quality Unit Award** published 26 Dec 2025.
- **CAPR 160-2 ICL 26-08** (16 Jun 2026): injury reporting only.
- **No change found** to CAPR 35-5, 60-3(I) or 160-1.
- **Vault note correction:** it calls CAPR 60-3 "Cadet Protection Program". That is CAPR **60-2**. CAPR 60-3 is Cadets At School (21 Aug 2026).

## C. Verified progression reference

**Officers, duty performance** (35-5 sec 2)

| To | Time | Level | Approver |
|---|---|---|---|
| 2d Lt | 6 months member | I + II Part 1 | Squadron CC |
| 1st Lt | 18 months as 2d Lt or TFO | II | Squadron CC |
| Capt | 30 months as 1st Lt or SFO | III | Group CC (wing if no groups) |
| Maj | 4 years as Capt | IV | Wing CC |
| Lt Col | 5 years as Maj | V | Region CC; temporary for 1 year |

No duty position is required. Age 21, HS diploma, recommendation, promotion board.

**NCOs** (sec 6; current or former military NCOs, E-4 enters as SSgt)

| To | Time | Level | Position, tenure | Limit |
|---|---|---|---|---|
| SSgt | none | I + II Part 1 | any | none |
| TSgt | 1 year | II | any | none |
| MSgt | 2 years | III | Squadron/Flight NCO, 2 yr | 1 per squadron/flight |
| SMSgt | 3 years | IV | NCO Advisor, 3 yr | 1 per group/wing/region |
| CMSgt | 4 years | V | Command NCO (now SEL), 4 yr | 1 per wing/region |

MSgt and above are temporary. Level and time cannot be waived.

**Flight officers** (sec 7, ages 18-20): FO 6 months + I + II Part 1; TFO 18 months + II; SFO 30 months + III. Former cadets: Mitchell FO, Earhart TFO, Spaatz SFO; at 21, 2d Lt, 1st Lt, Capt.

**Special, mission skill, professional** (all need Level I + II Part 1)
- Commanders: squadron up to 1st Lt, group up to Maj, wing Col.
- Military officers: equivalent grade, up to Lt Col. E-7 2d Lt, E-8 1st Lt, E-9 Capt.
- Skills: private pilot 2d Lt; instrument/commercial/ATP 1st Lt; CFI Capt; A&P 1st Lt; GROL 1st Lt; ground instructor 2d Lt.
- Professional: attorney as legal officer Capt; CPA as wing/region finance officer Capt; physician or dentist Capt; RN or PA 1st Lt; LPN or paramedic 2d Lt; certified educator as AEO 1st Lt, Capt after 5 years (3 with master's); chaplain 1st Lt to Maj; CDI 2d Lt.

**Levels** (40-1 paras 6-10, Atch 2)

| Level | Name | Requires (plus modules) | Award | Supports |
|---|---|---|---|---|
| I | Onboarding | Modules, Cadet Protection Basic | Membership Award ribbon | entry |
| II | Learning Phase | Technician rating, duty position, Yeager | Benjamin O. Davis, Jr. Award (certificate, no ribbon) | 1st Lt, TFO, TSgt (Part 1: 2d Lt, FO, SSgt) |
| III | Leadership Phase | Senior rating, mentor through Level I, 1 yr staff, 2 conferences | Grover Loening | Capt, SFO, MSgt |
| IV | Senior Leadership Phase | Master rating, presentation, 2 yrs staff, staff an activity/conference or instruct | Paul E. Garber | Maj, SMSgt |
| V | Executive Leadership Phase | 3 yrs staff (1 at group or higher), another activity, mentor through Technician | Gill Robb Wilson | Lt Col, CMSgt |

**Specialty ratings:** Leadership Award ribbon at Technician; bronze star at Senior; silver star at Master (40-1 7.3, 8.3, 9.3). Badge: plain, star, star with wreath (CAPP 200, 30 Apr 2026, P_200_89AFC6A6BF355.pdf). Exception: the AE badge uses a bronze then gold star (CAPP 50-2, Aug 2018).

## D. The five reports
1. **PSC: the user is right.** MBS: "Qualified Air Operations Branch Director or Ground Branch Director", with past ground/UDF experience for AOBD or past Mission Scanner for GBD. CAPWATCH lists both rows with no OR marker. Same fault, all reproduced except CELO:

| Qual | App demands | Should be | Evidence |
|---|---|---|---|
| AOBD | MP and MO | MP or MO, need not be current | MBS |
| GBD | GTL and UDF | either, current or not | GBD-WS states it outright |
| LSC | CUL and MSA | CUL or MSA | WIWG; MBS (2005) lists CUL only |
| DAARTU | GTM3, UDF, MRO, MSA | any one | DAART |
| DAARTO | MS, GTM3, UDF | any one | DAART |
| WAO | IC1, IC2, IC3 | any IC | **inferred** |
| CELO | MP and MO | either | **inferred** |

   Fix: one OR-group table keyed by AchvID, applied inside `assessEsPrerequisites`.

2. **Cadet Protection: yes, completing Advanced covers Basic** (60-2 3.2.4). Both refresh every 12 months. Adults have 60 days from joining. Cadets finish before 18, then yearly; open at 17. Lapsed members may not take part in activities; lapsed 18+ cadets also cannot promote. Who needs Advanced: table A.

3. **R&R "no duty assigned": a matching bug, not the member.** The NONE check needs the mapped name to equal the track name exactly. "RECRUITING AND RETENTION" never equals "RECRUITING AND RETENTION OFFICER". By the same logic IT and Aerospace Education NONE enrollees are always flagged if CAPWATCH uses "Information Technology Officer" and "Aerospace Education". Titles with "&", and "Director of Recruiting", also miss.
   - Fix: normalize both sides ("&" to "AND", drop trailing "OFFICER") and use one shared matcher in senior.ts, generators.ts and `web/src/features/members/shared.ts`.
   - Add P30-1 titles missing from the map: Director of Recruiting, Director of Retention, Information Technology Officer, Internal/External AE Officer, Cadet Fitness Education Officer, Cadet Education Leadership Officer, Disaster Relief Officer, Counterdrug Officer, Aircraft Maintenance Officer, Senior Enlisted Leader.
   - The exact CAPWATCH strings need one look.

4. **Commander terms** (30-1 Table 1, para 6.2):
   - Squadron/flight and group: 4 years; further 4-year terms with wing and region approval.
   - Wing: 3 years, plus one optional year from the region commander.
   - Region: 3 years, up to 90 days extension, no succession.
   - The May 2025 Bylaws (Art. XIV) set no term for these. The app shows none, though it already loads `Commanders.DateAsg` (tables.ts:381). Show "term ends", not "over limit".

5. **Safety: monthly, not annual.** Every cadet and senior needs safety education "at least once during each calendar month", logged in eServices (160-1 5.2.1.1). Units also hold a Safety RM Day each January to March (5.2.1.4). CAPR 160-1 states no participation ban for lapsed members. CAPWATCH has `SafetyBriefingsMonthly.txt` and `SafetyBriefingsQuarterly.txt`; the app does not import them.

## E. Not verified, and where to check
1. Live SQTR wording, especially LSC, WAO, CELO, PSC age: Ops Quals > Emergency Services > Print Blank Worksheets. My OR evidence is 2005-2020.
2. NCO tenure reading: National Command Chief or CAP/DP.
3. Exact `SpecTrack.Track`, `DutyPosition.Duty` and `Training.TypeCrs` values: list distinct values from the extract. Confirm the yearly refresher uses the course names in helpers.ts:97-100.
4. Whether `DutyPosition.DateMod` and `Commanders.DateAsg` are true start dates: compare a few known members.
5. Whether eServices auto-credits off-path Level 2 groups: one New-path member.
6. `SafetyBriefingsMonthly` columns: open the file.
7. QCUA 6 of 10 or 11: cadets@capnhq.gov.
8. Badge devices in CAPR 39-1: PDF too large to fetch; I relied on the track guides.
9. Whether a separate Retention track exists: none found; CAPP 226 (2005) is still listed.
