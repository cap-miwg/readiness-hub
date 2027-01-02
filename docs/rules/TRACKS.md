# Specialty track ratings

What the Hub lists for each rating comes from CAP's own study guides, one line per requirement, with the PDF page beside it in `server/src/domain/constants/specialtyTracks.json`. Every line was checked against an exact quote from its guide on 24 December 2026.

## How it works

- **On record:** exams, courses, Education and Training levels, awards, qualifications, and time in a job. The Hub checks these.
- **Qualifications:** one held now or before counts, however long ago, and pilot ratings count. Items that ask a member to stay current or keep a qualification need one held now.
- **With a mentor:** everything else. eServices keeps no record of it, so the Hub lists it and never calls it missing.
- **Time in a job** counts only positions a member holds now, from the date eServices shows. Earlier service isn't in the file, so the count can be low, and the page says so.
- **Ready to ask** means the online exam is passed and everything else on record is done. Ratings with no online exam never show as ready.
- Where a guide allows a second route the records can't show, a proven route counts and an unproven one goes to the mentor list.
- These tracks have no current guide on CAP's publications page: Health Services, Plans and Programs, Drug Demand Reduction, Flight Operations and Transportation. Organizational Excellence was rescinded on 30 April 2026.

When CAP updates a guide, change its entry in the JSON file and its date here.

## Guides

| Track | Guide | Edition | Items: Technician, Senior, Master |
|---|---|---|---|
| Administration | [CAPP 205](https://www.gocivilairpatrol.com/media/cms/P205_971634F7B6FB8.pdf) | 2015-11 | 13, 10, 8 |
| Aerospace Education | [CAPP 50-2](https://www.gocivilairpatrol.com/media/cms/P0502_Aerospace_Ed_Specialty_Track__D2FE570D84B79.pdf) | 2018-08 | 12, 15, 15 |
| Cadet Programs | [CAPP 60-11](https://www.gocivilairpatrol.com/media/cms/P_6011_919C5849F2A2E.pdf) | 2026-06 | 16, 19, 15 |
| Chaplain | [CAPP 40-80](https://www.gocivilairpatrol.com/media/cms/P_4080_2022_C327F8B9DD0EA.pdf) | 2026-04 | 12, 12, 12 |
| Character Development | [CAPP 40-80](https://www.gocivilairpatrol.com/media/cms/P_4080_2022_C327F8B9DD0EA.pdf) | 2026-04 | 10, 12, 10 |
| Command | [CAPP 40-35](https://www.gocivilairpatrol.com/media/cms/CAPP_4035_Command_Track_8abf4af32bdaa.pdf) | 2026-06-29 | 15, 14, 11 |
| Communications | [CAPP 214](https://www.gocivilairpatrol.com/media/cms/P214_3253F4F05A7E9.pdf) | 2016-04-06 | 15, 14, 14 |
| Emergency Services | [CAPP 70-3](https://www.gocivilairpatrol.com/media/cms/CAPP_703_5_Mar_18_693D84E455FEE.pdf) | 2025-10-15 | 18, 18, 18 |
| Finance | [CAPP 202](https://www.gocivilairpatrol.com/media/cms/P202_9C1D78BB6241B.pdf) | 2012-06-22 | 15, 14, 20 |
| Historian | [CAPP 40-110](https://www.gocivilairpatrol.com/media/cms/P_40110_17FE9D4E589F5.pdf) | 2021-02-01 | 10, 10, 7 |
| Information Technology | [CAPP 227](https://www.gocivilairpatrol.com/media/cms/P227_7591C52DB2458.pdf) | 2013-02-14 | 14, 13, 12 |
| Inspector General | [CAPP 40-20](https://www.gocivilairpatrol.com/media/cms/P040_020_IG_Specialty_4E310A98E290B.pdf) | 2018-01-15 | 15, 14, 15 |
| Legal | [CAPP 219](https://www.gocivilairpatrol.com/media/cms/CAP_P219_619D45B95ADE1.pdf) | 2015-07-15 | 8, 8, 7 |
| Logistics | [CAPP 206](https://www.gocivilairpatrol.com/media/cms/P206_262008A414DF1.pdf) | 2013-04-18 | 15, 19, 18 |
| Operations | [CAPP 70-1](https://www.gocivilairpatrol.com/media/cms/CAPP_701__Operations_Officer_Specialty_Track_Guide_9756cd381771d.pdf) | 2025-10-15 | 18, 16, 19 |
| Personnel | [CAPP 200](https://www.gocivilairpatrol.com/media/cms/P_200_89AFC6A6BF355.pdf) | 2026-04 | 14, 17, 18 |
| Education and Training (eServices still says Professional Development) | [CAPP 40-40](https://www.gocivilairpatrol.com/media/cms/P_4040_80734110E9286.pdf) | 2021-04-26 | 10, 15, 12 |
| Public Affairs | [CAPP 201](https://www.gocivilairpatrol.com/media/cms/P201_E863B3730B059.pdf) | 2024-01-18 | 11, 14, 13 |
| Recruiting and Retention | [CAPP 226](https://www.gocivilairpatrol.com/media/cms/P226_F16C99A8887EE.pdf) | 2005-05-26 | 15, 16, 15 |
| Safety | [CAPP 40-160](https://www.gocivilairpatrol.com/media/cms/P_40160_D827A7255223B.pdf) | 2022-08-15 | 16, 12, 13 |
| Standardization/Evaluation | [CAPP 212](https://www.gocivilairpatrol.com/media/cms/P212_B3D9AC6EBB375.pdf) | 2017-12-04 | 14, 15, 14 |

## What the guides leave unclear

### Administration (CAPP 205)

- The guide is dated November 2015 with no day given. Regulation numbers in it may have changed since.
- There is no exam for the Senior rating. The Technician and Master exams are online with a passing score of 80 percent.
- The guide says Senior Member Professional Development Program Level II and Level III. These are today's Education and Training Levels 2 and 3.
- Time as an administrative officer, director of administration or assistant to either counts for all three ratings.
- Master: six months at group level or higher is one of three options, and it can overlap the 18 months. The other two are supporting a multi-unit activity of 40 hours or more, or earning the administrative rating under incident command system standards.
- Master: a self-inspection judged by your supervisor or an outside evaluation will do. The guide ties the outside evaluation to the time since your Senior rating.

### Aerospace Education (CAPP 50-2)

- The guide gives only a month for its date, August 2018. It predates CAPR 40-1 and still cites CAPR 50-17 for senior member training.
- The sign-off checklists and the requirement lists do not match exactly. Reading the listed publications (Technician) and knowing the duties at every level (Master) appear only as requirements on the checklists. The aerospace education member item (Technician) and the Squadron AE Achievement Award item (Master) are missing from the checklists. All are included here.
- The Yeager Award can be earned at any time before the Senior rating.
- Positions that count for service: aerospace education officer or assistant at a squadron, or an internal, external or lead aerospace education position at group or wing. Region positions are listed only for the Master rating.
- The guide says AFA without spelling it out. It was the Air Force Association in 2018 and is now the Air & Space Forces Association.

### Cadet Programs (CAPP 60-11)

- The guide gives only a month for its date, June 2026. The rating requirements are in Part 6, with background in Part 1.
- Ratings are earned in order. The guide lists 45 knowledge topics for Technician, 47 for Senior and 27 for Master, each with the regulation or pamphlet section to read. They are grouped here by theme.
- Technician and Senior service counts in any position listed in section 2.2 of the guide, such as leadership, aerospace education, fitness, testing or recruiting officer, character development instructor, commander or deputy.
- Master service counts only as deputy commander for cadets, commander, director of cadet programs or assistant director of cadet programs, while Senior rated. The guide says no other position meets it.
- Training Leaders of Cadets Basic is required for Technician and Intermediate for Senior. Neither can replace the other, and the On Demand version does not count. The guide sets no Training Leaders of Cadets course for Master.
- The courses and the minimum months of service cannot be waived. Other performance requirements and the duty assignment can be in extenuating circumstances, by a request that goes through the unit and wing commanders to national cadet programs.
- The Technician item about interviewing new cadets is cut off in the guide after the words 'share with'. The next item says to share with the on-the-job training mentor, so that is assumed here.
- The page numbers quoted in the guide's table on how to earn the Technician rating do not match where the requirements actually are.

### Chaplain (CAPP 40-80)

- The guide gives only a month for its date, April 2026.
- This track has no online test at any rating. The wing or region chaplain certifies each rating.
- Each rating is described twice, in a position description (pages 10 to 11) and a sign-off checklist (pages 12 to 14), and the two do not fully match. Items from either one are included here.
- Only on the checklists: the continuity book (Technician) and the worship service (Master). Only in the descriptions: the general knowledge items, the talk to a group outside CAP (Senior) and mentoring a chaplain (Master).
- For Master, the description says to present at a Chaplain Corps Region Staff College. The checklist also accepts an annual conference or a Training Leaders of Cadets course.
- For Technician, the checklist says the 6 months must be at squadron level. The description does not.
- The guide uses both 'Chaplain Corps Regional Staff College' and 'Chaplain Corps Region Staff College' (CCRSC) for the same course.
- The dates in the guide's recommended reading list are old, so check for the current version of each publication.

### Character Development (CAPP 40-80)

- The guide gives only a month for its date, April 2026.
- This track has no online test at any rating. The wing or region chaplain certifies each rating.
- Each rating is described twice, in a position description (pages 28 to 30) and a sign-off checklist (pages 31 to 33), and the two do not fully match. Items from either one are included here.
- For Master, the description asks everyone to mentor another character development instructor. The checklist asks it only of those serving at wing or region level.
- For Master, the description asks for one leadership role: serving on a wing or higher Chaplain Corps committee or task force, or presenting at a Chaplain Corps Region Staff College. The checklist asks for presenting at an annual conference, Training Leaders of Cadets course or Chaplain Corps Region Staff College, and does not mention a committee.
- For Technician, the checklist says the 6 months must be at squadron level. The description does not.
- Unlike the chaplain track, this track does not list the character development facilitator course.
- The dates in the guide's recommended reading list are old, so check for the current version of each publication.

### Command (CAPP 40-35)

- This edition replaced CAPP 222 (December 2022). Members who earned a Command rating under CAPP 222 keep it. Anyone still working on a rating on or after 29 June 2026 must meet these requirements (page 3).
- Training in the track starts only after Level 3 is complete, with a mentor assigned and either six months as an active senior member or an assignment as squadron commander or senior enlisted leader (page 6).
- Technician: the 12 months may be in any primary staff job at any level, not only a command job. Deputy commander or senior enlisted leader is preferred but not required.
- Senior: the two years must be as a commander or senior enlisted leader at squadron or group level, though the checklist on page 14 says squadron level only. The three years may be any mix of command, senior enlisted leadership and primary staff.
- The time spent 'training in the track' (6, 12 and 18 months) is time enrolled or at a rating, not time in a duty position, so no records check is attached.
- Technician: the main text asks for the Training Leaders of Cadets Basic course (page 8). The checklist asks for Basic and Intermediate (page 12).
- Senior: the main text describes a review board built on case studies, while the checklist instead asks for a resume as if applying to be a region commander or senior enlisted leader (page 14). Both are listed here.
- Master: the same difference appears, with a review board in the main text (page 10) and a resume in the checklist (page 16). The Board of Governors meeting is in the main text but not on the checklist.
- Master: the main text asks for 18 months of training in the track after Senior (page 10). The checklist asks for 18 months serving on staff in a Senior rated Command role (page 16).
- Master: page 5 says the wing or region commander approves and enters the rating, while pages 10 and 11 say the National Commander or a designee gives final approval.
- Master: page 10 is missing the start of the sentence on who evaluates the checklist, and it says 'Technical Rating' where it appears to mean Technician rating.
- The guide says members take quizzes and an end-of-level online test (page 6), but no rating lists passing a test among its requirements, so none is listed here.
- Course names: the records checks use 'ORM Basic' and 'ORM Advanced' for the Basic and Advanced Risk Management courses, and the Squadron and Group 'Command Course Certificate' for the commander courses. The Wing Commander's Course is probably 'RWCC' in CAPWATCH, but the guide does not confirm that, so no check is attached.

### Communications (CAPP 214)

- The guide says Level I, II and III of the Senior Member Professional Development Program. These are written here as Education and Training Levels 1, 2 and 3.
- Technician mission: the text on page 8 only asks for one mission in any communications capacity, but the checklist on page 9 adds an 8 hour minimum. The checklist version is used here.
- Two Senior items appear only on the Senior checklist (page 12), not in the text on pages 10 and 11: completing ICS 300, and planning and running a communications conference or exercise.
- The four incident command courses for Technician are one line in the guide (IS 100, 200, 700 and 800). They are split here so that each one can be checked on its own.
- Senior service can also be met by 18 months as a Communications Unit Leader. The automatic check only covers the 12 months as a unit communications officer or assistant.
- Meetings, missions and exercises done for a lower rating count toward the totals for the next one.
- The checklists ask for proof to show your trainer: net logs for Senior (page 12), and for Master the class and meeting plans with rosters, plus sign-in sheets or logs from missions as unit leader (page 15).
- Communications Unit Leader is matched to both the older CUL qualification and the newer COML types 3, 4 and 5.
- Regulation and form numbers (such as CAPR 100-3, CAPR 60-3 and CAPR 174-1) are the ones the guide used in 2016. Check the current CAP publications list.

### Emergency Services (CAPP 70-3)

- Ratings must be earned in order. Level 1 and the General Emergency Services qualification must be complete before enrolling in the track.
- The guide says 'Senior Member Professional Development Program' Levels I to III. Those are today's Education and Training Levels 1 to 3.
- The guide says 'CAPs Mission Management System' and notes it is currently WMIRS.
- Service counts as a primary or assistant in any position on the guide's list, including emergency services, training, search and rescue, disaster preparedness, homeland security, counterdrug, drone and operations officers. Operations officer time can count toward both tracks if the commander approves.
- Attachment 3 says the broadening course for Senior and Master must be attended in residence. The checklist itself does not mention that. A wing or region emergency services academy can count with written approval from national operations.
- For Senior, the incident staff qualification must be different from the one used for Technician. Mission safety officer appears on both lists in Attachment 1.
- Attachment 2 is headed 'CAPP 211', the number of an older Operations guide, but it is the list this guide uses for Master.
- Exams are open-book and online, with an 80% passing score.
- Time requirements can be waived only rarely, at the request of the wing or region commander and with approval from national operations.

### Finance (CAPP 202)

- The guide dates from June 2012, so regulation numbers, forms, websites and software names in it may have changed since.
- Each exam is online and open book with no time limit. The passing score is 80 percent, and a failed exam can be retaken after 7 days.
- The guide sets no Education and Training level for any of the three ratings.
- Master: the text requires 24 months at wing level or higher with a Senior rating, as finance officer or assistant. The checklist only says 24 months as a financial manager at the Senior level.
- Master: the checklist lists the satisfactory WFA report twice. The guide never spells out WFA.
- Master: the item on the wing administrator applies only if your wing has one.
- Master: region-level candidates should read region where the checklist says wing.
- Master: the guide says to mail the finished checklist to National Headquarters Financial Management to receive a Master certificate. That instruction is from 2012.

### Historian (CAPP 40-110)

- A bachelor's degree or higher in history waives several Technician items: the terms and concepts, historiography, the one-day workshop and the six months of service. A bachelor's degree across several fields with a significant history component also waives the six months.
- For Senior, a master's degree or doctorate in history, or a master's with a significant history component, waives the six months of service, and the checklist says a master's degree or higher also waives the 10 volunteer hours. For Master, a doctorate in history, or one with a significant history component, waives the 12 months.
- Cadets can earn the basic Historian badge by completing the Technician requirements, but they receive the rating itself only when they become senior members (page 5).
- The guide uses the older name Professional Development Program for Levels II and III. They are shown here as Levels 2 and 3 of today's Education and Training Program.
- Only Technician has an online test. The guide sets no test for Senior or Master.
- Senior: the guide disagrees with itself on reading. Page 9 and page 18 ask for three books from the reading list plus the Gaddis book. The checklist on page 11 also says to read 'an additional two'.
- Master: the main text asks for one item from a list of three (briefing, conference presentation or annual history) and one from a separate list of ways to tell the public about CAP history (page 14). The checklist folds both into a single choice of one (page 16) and leaves out the historical display or marker option. The main text is followed here.
- Master: for the journal reading, the main text asks for three articles from a listed national society's journal. The checklist instead asks for membership in a society and the articles in three issues.
- Regulation numbers do not always match. The role of wing and region historians is cited to CAPR 20-1 on page 5 and CAPR 30-1 on page 7. Some passages cite the 210 series (210-1, 210-2, 210-3) where others cite CAPR 110-1, 110-2 and 110-3 for the same subject.
- Workshops, volunteer work and conferences need your on-the-job supervisor's approval, and the workshop must be approved in advance.

### Information Technology (CAPP 227)

- The guide says Level One of the Senior Member Professional Development Program. It is written here as Education and Training Level 1. The guide sets no higher Level for the Senior or Master rating.
- Every exam is online, open book and untimed. The passing score is 80%, corrected to 100% (page 5).
- Technician activities, do at least five of seven: monthly unit IT updates for six months; two current event discussions; one IT lesson or activity; one automated data tool for unit leaders; online OPSEC training; help update IT plans; attend an IT activity, online workshop or conference seminar.
- Senior activities, do at least five of seven: monthly unit IT updates for twelve months; two current event discussions; an IT activity for cadets or seniors; write or update the unit IT plan of action; attend an IT activity, online workshop or conference seminar; build and keep a collection of IT resources; support the IT setup of a wing or higher activity.
- Master activities, do at least five of seven: plan and run an IT activity or online workshop; attend two IT events; give an IT presentation at a wing, region or annual conference; write a vulnerability assessment of one unit (no hacking); build or improve a program that prepares an IT officer for inspection; mentor a senior member through the Senior rating; mentor cadets in IT.
- OPSEC training appears twice for Technician: as part of the Level One prerequisite and again as one of the seven activities.
- Senior and Master service must be in addition to the time served for the lower ratings. The guide also calls it non-cumulative without explaining the word.
- Service positions that count. Technician: squadron IT officer or assistant, unit webmaster or Web Security Administrator. Senior: squadron IT officer, assistant to a group or higher IT officer, or group or higher webmaster or Web Security Administrator. Master: squadron or group IT officer, or wing or region director of IT or assistant.
- Reviewing the discussion topics and knowing CAP's IT teaching materials come from the commander's checklist on page 19, which applies to all three ratings.
- Cadets who serve as cadet IT officers cannot earn the rating (page 9).

### Inspector General (CAPP 40-20)

- This guide dates from January 2018 and uses older names. It cites CAPR 50-17 and the Professional Development Program, now CAPR 40-1 and the Education and Training Program.
- Training may begin once Level 1 is complete (page 4).
- The guide sets no rating exam. An Inspector General (IG) evaluates each item on a worksheet: a Senior or Master rated IG for Technician, a Master rated IG for Senior, and a Master rated IG at region or national level for Master. The wing or region commander certifies Technician and Senior. The CAP Inspector General approves Master.
- Technician: the older IG Basic Course counts in place of both the Investigating Officer and Introduction to Inspection courses. Because either route is accepted, no records check is attached. The likely CAPWATCH names are 'IG Basic Course', or 'Investigating Officer Certification' together with 'Intro to Insp'.
- Technician: the first of the two unit inspections can also be used to finish the Inspection Augmentee course.
- Senior: the worksheet says the complaint analysis and report must be in addition to the one done for Technician (page 14).
- Senior: the service time may be as a wing or region IG or as an assistant at wing, region or national level.
- Master: the service time is more than two years as a wing or region IG or on the national IG staff. An assistant with more than two years may apply only if a wing or region IG recommends it.
- Master: the guide disagrees with itself on inspections. The knowledge section asks for two more as Team Chief beyond the Senior requirement (page 15). The service section and the worksheet ask for one more since Senior (pages 15 and 17).
- Master: the worksheet on pages 17 and 18 adds items that the main text does not list: the frivolous complaint worksheet, the graded work products, and past or current service as a wing or region commander, wing staff director or region deputy chief of staff.
- Master: the main text asks for one educational session on inspections and one on complaints (page 15). The worksheet lists the complaint session twice and never lists the inspection one (page 17), which looks like an error.
- Master: the IG College is probably 'NIGC' in CAPWATCH, but the guide does not use that name, so no check is attached. The IG Senior Course must come first.

### Legal (CAPP 219)

- This track has no written tests at any rating, in recognition of the member's training as an attorney (page 3).
- The guide says Level I, II and III of the Senior Member Professional Development Program. These are written here as Education and Training Levels 1, 2 and 3.
- Technician has no minimum time: the service requirement is met on appointment as a CAP legal officer (page 5). Appointment needs approval from the wing or region legal officer, or in some cases the Chief of the Legal Officer Corps (page 4).
- Senior service: page 8 asks for three years as a legal officer or assistant at any level, while the checklist on page 9 says three years since completing the Technician rating. The checklist version is used here.
- Some know items are not on the guide's checklists. The client, chain of command and regulation structure items (Technician), the inspector general item (Senior) and the every-position item (Master) come from its list of what an officer at that level is expected to do. The forms, inspection guide and mentoring items come from its guidance text.
- The unit professional development officer or commander certifies Technician and Senior. The Chief of the CAP Legal Officer Corps approves Master through eServices (pages 3 and 10).
- The guide's reading lists are on page 6 (Technician) and pages 8 and 9 (Senior). Publication numbers date from 2015, so check the current CAP publications list.

### Logistics (CAPP 206)

- The guide dates from April 2013, so regulation numbers, form numbers and the surplus property program names in it may have changed since.
- Each exam is open book with no time limit. The passing score is 80 percent, and a failed exam can be retaken after 7 days.
- The guide sets no Education and Training level for any of the three ratings.
- The minimum service times can be waived only by the wing or region commander, for documented prior logistics experience. The guide calls this rare.
- Technician: time as an assistant or primary officer can be combined, but it must stay within one specialty (logistics, supply or transportation).
- Senior: the 12 months must be as the primary officer. Assistant time does not count.
- Master: the 18 months must be either as the primary officer at unit level supervising assistants, or as primary or assistant at group level or higher.
- Technician: the vehicle item applies only if your squadron has vehicles assigned.
- Master: the text requires mentoring a member through a rating. The checklist instead asks you to explain how logistics officers can benefit from CAP's mentoring programs.
- Master: the guide requires qualifying as a logistics branch chief in OPSQUALS. The current list of emergency services qualifications has Logistics Section Chief but no logistics branch chief, so ask your wing how this is met today.
- ORMS is CAP's online property and equipment system. The guide does not spell out the name.

### Operations (CAPP 70-1)

- Ratings must be earned in order, and Level 1 must be complete before enrolling in the track. A pilot certificate is not required.
- The guide says 'Senior Member Professional Development Program' Levels I to III. Those are today's Education and Training Levels 1 to 3.
- The guide says 'CAP's Mission Management System'. That is WMIRS, as the companion guide CAPP 70-3 states.
- The Senior checklist does not list an online test, although the Technician and Master checklists do. The general section says every level's knowledge is shown by an online, open-book test with an 80% passing score, so the test is included here for Senior.
- Senior asks you to hold, or have held, a mission qualification for 18 months. Attachment 1 says Senior members must be qualified, without mentioning past qualifications.
- Master asks for 12 months of service at wing level or higher and also 18 months of training at the Senior level, so Master takes at least 18 months after the Senior rating.
- For Master you need one qualification from each of two lists in Attachment 1. Some appear on both lists, and the guide does not say whether one can count for both.
- Time requirements can be waived only rarely, at the request of the wing or region commander and with approval from national operations.

### Personnel (CAPP 200)

- The guide is dated April 2026 with no day given.
- Each exam is online and open book with no time limit. The passing score is 80 percent, and a failed exam can be retaken after 7 days.
- Technician: the text says six months as a unit personnel officer or assistant. The checklist only says six months as a personnel officer.
- Technician: the text asks members to complete the forms on the reading list, but the list marks CAP Forms 2b and 13 as Master rating items.
- Senior: judging three places to buy uniforms and insignia appears only in the checklist, not in the text.
- Senior: the text accepts a self-inspection rated by your supervisor or an outside evaluation. The checklist mentions only an outside evaluation.
- Master: the text accepts a self-inspection rated by your supervisor or an outside evaluation. The checklist mentions only an outside evaluation.
- Master: the guide does not say the full 18 months must come after the Senior rating. Only the 6 months at group level or higher are tied to holding it.
- Master: processing charters and deactivations is in the text but missing from the checklist.
- Master: region-level candidates should read region where the checklist says group or wing, where that applies.

### Education and Training (CAPP 40-40)

- CAPWATCH still calls this track Professional Development. The guide calls it Education and Training, and the job Education and Training Officer (ETO).
- The guide sets no online test for any of the three ratings. A mentor signs off each item and the unit commander certifies the rating.
- The duty lists headed 'Position Description' describe the job at each level and are not signed off, so they are not listed as requirements.
- Technician: helping the commander match training and assignments to the unit's needs is a sign-off item only on the checklist (page 12). In the main text it appears only as part of the job description.
- Technician: the reading list is worded as something new officers 'should' read, not as a signed-off item. The titles in bold, which the guide calls critical, are CAPR 1-1, CAPR 40-1, CAPR 60-1 Chapter 1, CAPP 40-7 and CAPP 40-40.
- Technician: the forms to explain and process are CAPF 11, CAPF 17, the online application for training awards and CAPF 45. The guide still gives CAPF 11 its older Professional Development title.
- Senior: service at group or wing level is recommended, not required. Master: service at wing level or higher is recommended, not required.
- Senior: the letter may ask an outside agency for materials, tell its members about training, or ask National Headquarters for credit for outside military education. The main text points to CAPP 1-2 as the writing guide and the checklist points to AFH 33-337.
- Master: the main text says the two-hour course must fit a group or wing need (page 11), while the checklist says a unit or group need (page 14). It must actually take place, must not have been used for the Senior rating, and should not repeat the regular Education and Training curriculum.
- Master: the main text asks for 18 months as an Education and Training Officer (page 11), while the checklist also accepts time as an assistant (page 14).
- Region-level candidates for Master substitute region for wing where it applies (page 14).

### Public Affairs (CAPP 201)

- Each exam is open book with no time limit, and the passing score is 80 percent.
- Level 1 must be complete before entering this track. The guide states this in its preface, not in the Technician checklist.
- Senior and Master: the item about contacting subordinate units applies only if you are assigned above the squadron level.
- Senior: the 12 months must be served while holding the Technician rating. Master: the 18 months must be served while holding the Senior rating.
- Senior and Master: the guide asks for four additional news stories at each level.
- The guide says Level II and Level III. These are today's Education and Training Levels 2 and 3.

### Recruiting and Retention (CAPP 226)

- This guide dates from 2005 and names regulations, forms and headquarters offices from that time. Check the current CAP publications list before relying on any number in it.
- The guide sets no written exam for any rating, and no Education and Training Level for any rating.
- Know items come from the guide's training objectives. Serve and do items come from its performance requirements.
- The Technician internship is six months, but the guide does not say which position counts. The check here assumes time assigned as a recruiting and retention officer or assistant.
- The Technician recruiting ribbon rule works out to seven new members (one Senior Recruiting Ribbon) or eight (a Cadet Recruiting Ribbon with three bronze clasps).
- Master service is either 12 more months at group or higher, or 24 months as a Senior level recruiting and retention officer. The automatic check only covers the 24 month route.
- Technician also needs a Technician rating in some other specialty track. The guide prefers Public Affairs, Cadet Programs or Senior Programs.
- The guide does not say in so many words that Senior requires the Technician rating or that Master requires the Senior rating, but its internships are served at the rating below.

### Safety (CAPP 40-160)

- Every assigned reading has a quiz in AXIS, the online course system. Quizzes and the end-of-level test must be taken in order with a score of at least 80%, and the end-of-level test opens only after the other quizzes for that level are done (pages 4 and 6).
- The Technician checklist is signed by a Senior or Master rated safety officer. The Senior checklist is signed by a Master rated safety officer or the wing director of safety. The Master checklist is signed by a Master rated safety officer at a higher echelon.
- Only the CAP Chief of Safety (CAP/SE) can approve and record the Master rating, after the wing commander recommends it.
- Technician, CAPSIS reports: the guide says to complete 'one actual or simulated safety report' that involves 'an individual, an aircraft, and a vehicle'. It is unclear whether that means one report covering all three or one of each, so members should ask their mentor.
- Senior: the 12 months must be served as a safety officer who already holds the Technician rating.
- Master: the National Safety Officer College must have been completed in 2020 or later. A course record alone does not show that unless its date is checked, so no records check is attached. The likely CAPWATCH names are 'National Safety Officer College (NSOC)' and 'National Safety Officer College - SMS (NSOC-SMS)'.
- Master: the activity safety officer requirement may have been met at any time in the member's CAP career.
- The guide says 'Intermediate RM' and 'Advanced RM' (risk management). The records checks use the CAPWATCH names 'ORM Intermed.' and 'ORM Advanced' (operational risk management), which appear to be the same courses under the older name.
- The guide overlaps itself on CAPR 160-2: Chapter 5 is assigned for both Technician and Senior, and Chapter 6 for both Senior and Master.
- The rating checklists are linked from the guide but are not printed in it, so they were not compared with the text.

### Standardization/Evaluation (CAPP 212)

- The guide says Professional Development Level 1, II and III. These are written here as Education and Training Levels 1, 2 and 3.
- Level 1 and being a designated, current CAP instructor pilot are prerequisites for entering the track, not just for finishing the Technician rating (page 3).
- The guide lists Form 5 currency and instructor pilot currency as separate lines at every rating. They are merged here into the instructor pilot item.
- Form numbers (CAPF 5, 9, 99 and 107) and regulation numbers are the ones the guide used in 2017. Check the current CAP forms and publications lists before relying on them.
- The guide's National Check Pilot Standardization Course is matched to the training record named National Check Pilot Standards Course.
- The Master rating's check pilot meeting item is worded as a must on page 15, but it sits in the position description and is missing from the Master checklist on page 16.
- Exams are open book with no time limit, and the passing score is 80% (page 4). The guide says the readings in its Table 2 (pages 7 and 8) are what the exams are made from.
- Service time counts as either an assistant or the primary stan/eval officer, or a mix. Senior time is served at the Technician level and Master time at the Senior level. A wing or region commander can waive the minimum times, but the guide calls this rare (page 4).
