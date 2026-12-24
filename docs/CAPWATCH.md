# CAPWATCH ingestion reference

## What CAPWATCH is

CAPWATCH is the bulk data-extract facility of eServices. One HTTP GET returns one zip containing the full membership and operational dataset for an organization and (optionally) everything subordinate to it. No deltas, no pagination.

```
GET https://www.capnhq.gov/CAP.CapWatchAPI.Web/api/cw?ORGID=<orgid>&unitOnly=0
Authorization: Basic base64(eservices_username:eservices_password)
```

- `ORGID` is the eServices internal organization key, **not** the charter number. Find it in `Organization.txt`, or on the CAPWATCH page in eServices (Administration, CAPWATCH Text Files Download), where each choice in the list carries its ORGID.
- A `403` means bad entitlement OR a charter number in the ORGID slot OR a lapsed annual attestation; eServices does not distinguish.
- Download permission requires the annual CAPWATCH Security course and a self-attestation approved by your commander. When it lapses, downloads stop with 403s. Put the renewal on a calendar.
- NHQ blocks downloads daily 00:00-02:30 Central. The default fetch schedule (04:00 Eastern) clears it.

## What the Hub loads

The authoritative registry is `server/src/ingest/tables.ts`: exact filenames, per-column allowlists, and target types. Files not registered are skipped and logged. Columns not allowlisted are dropped and never stored; that includes `Member.txt`'s `SSN`, `Gender`, `Profession`, `EducationLevel`, `Citizen`, and `Ethnicity` columns. Meeting attendance and vehicle, equipment and property files are loaded. From the unit address file, only the town and map position of each unit's main meeting place are kept; street, mailing and shipping addresses are dropped, and member addresses are never loaded. From the safety file, only the CAP ID and date are kept, for a little over a year.

Parsing rules:

- Header-name based, never positional. CAPWATCH inserts columns over time (13 additions 2017-2026); positional consumers break silently.
- RFC 4180 CSV (quoted commas, quoted newlines), CRLF line endings, optional BOM.
- `01/01/1900` is the CAPWATCH null-date sentinel; it becomes NULL.
- `DoNotContact` is honored by anything that would ever contact members.
- `DutyPosition.ORGID` is where the duty is held, which may differ from the member's home unit. Org scoping always joins through `members.orgid`.

## Adoption sideload (optional, not CAPWATCH)

Two CSV files show how many members in each unit use their wing Google account. Most wings won't have them. The headers must be exactly:

```
GoogleAdoptionStats.csv: Unit,RosterCount,TotalAccounts,ActiveUsers,RecentLogin,GmailActive,DriveActive,AdoptionRate,CollectionDate
GoogleAdoptionUsers.csv: Unit,Email,FullName,IsActiveUser,HasRecentLogin,LastLoginDate,HasGmailActivity,HasDriveActivity,CollectionDate
```

An administrator's session posts them to `/api/admin/ingest/adoption`. The figures show under **Admin** once there are any.

## PII

The extract carries names, CAP IDs, dates of birth, home addresses, phone numbers, and parent/guardian contact details; roughly half of CAP's membership are cadets, who are minors. The Hub stores only the columns it needs, never keeps the raw ZIP, never writes a member's row to a log, and never shows members a birth date or a parent contact. Administrators see birth dates in one report, for cadets about to turn 18 or 21. Keep every deployment behind authentication, use TLS for anything non-localhost, and treat database backups as PII (encrypt, cap retention).
