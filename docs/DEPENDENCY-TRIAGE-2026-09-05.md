# Web dependency triage, September 5, 2026

The container build reported three vulnerable packages: jsPDF 3.0.4 (critical), React Router 6.30.6 (moderate), and react-router-dom 6.30.6 (moderate through React Router). Existing local npm advisory cache entries were matched against the lockfile, then checked against public maintainer advisories. A fresh npm audit was not run successfully: automatic approval review rejected transmitting the dependency inventory to the public registry. No such inventory was sent by the successful remediation command.

## Targeted change

Updated jsPDF to 4.2.1 using `npm install jspdf@4.2.1 --ignore-scripts --no-audit`. Only jsPDF's package entry changed; existing jsPDF AutoTable 5.0.8 already supports jsPDF 4. React Router and other dependency versions remain unchanged.

The [jsPDF 4.0.0 release](https://github.com/parallax/jsPDF/releases/tag/v4.0.0) identifies restricted Node filesystem access as its only breaking change. Readiness Hub generates PDFs in the browser. The [4.2.1 release](https://github.com/parallax/jsPDF/releases/tag/v4.2.1) includes subsequent security fixes, making it the targeted update rather than stopping at 4.0.0.

Before this update, inspected export code used browser ESM jsPDF, text, AutoTable, application-generated PNG images, and `save()`. It did not call the affected new-window output overloads, addJS, AcroForm, XMP metadata, free-text annotations, or Node file-loading paths. This explains the lack of an identified reachable exploit in the current export flow; it does not make retaining the affected library preferable to updating it.

## Remaining router advisories

- [SSR constructor injection](https://github.com/remix-run/react-router/security/advisories/GHSA-337j-9hxr-rhxg): upstream explicitly excludes declarative mode. The app uses `BrowserRouter` with client rendering, without manual SSR/hydration.
- [Unexpected external redirect](https://github.com/remix-run/react-router/security/advisories/GHSA-wrjc-x8rr-h8h6): requires attacker-supplied navigation paths. Inspected navigation destinations are fixed application paths or server-generated finding links. Scope values are placed in query parameters, not accepted as arbitrary destination paths.

Both advisories list 7.18.0 as patched. No patched 6.x release was identified. A router major-version migration is deferred for separate compatibility validation. Keep untrusted full destination URLs out of navigation calls in the meantime.

## Validation

- Web typecheck passed.
- 44 relevant report formatting, report viewer, and org chart tests passed.
- Actual browser exports on the isolated 119-member synthetic dataset passed for promotion eligibility, membership expiration, training, and org chart. Each PDF identifies jsPDF 4.2.1 as producer; Poppler parsed their one-, three-, and four-page documents and extracted expected headings/provenance. No browser exceptions occurred.
- The QA Vite process required a forced restart to discard its old optimized jsPDF dependency; this was verified from the generated PDF producer rather than assumed from package installation.
