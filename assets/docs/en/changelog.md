# Changelog

This site keeps evolving. Every version is recorded here — **what was added, what changed, what was removed, and what still is not good enough**. Newest first.

> This page is public and describes only **user-visible changes**; it contains no internal implementation details.
> This English page lists changes from v3.40.0 onward. Earlier versions are summarised in the repository's CHANGELOG.

---

## 27.01.01.4 · 2027-01-01 (Tracing to the Source)

### Security: no silent fallback when secrets are missing

- If the keys used to encrypt and obfuscate sign-in tokens are not configured, the site now refuses to issue or decode tokens instead of falling back to a fixed built-in value, so a missing configuration can no longer let anyone forge credentials from a public constant.
- An empty key is never treated as "pass through unencrypted"; the token chain stays protected at all times.

### Security: consistent replay protection, logging and upload limits

- Duplicate-submission detection no longer depends on how a URL's query string is written: the same action with unrelated extra parameters is still recognised as the same submission, so a captured request cannot be replayed by tweaking the URL.
- Runtime logs now strip line breaks and control characters, preventing outside input or error text from forging log lines and keeping incident records trustworthy.
- Custom avatar uploads now share the same pixel ceiling as main image uploads, so both upload paths enforce the same decompression protection.

### Configuration and maintenance notes

- No new user-facing settings and no database schema update are required; a production deployment must keep the token key entries in its configuration intact. The key-file integrity manifest has been re-signed so the control panel's file check matches this release.

## 27.01.01.3 · 2027-01-01 (Mending the Gaps)

### Security: tighter sign-in and account credentials

- Sign-in by email code now applies the same suspension checks as password sign-in and two-factor verification, so a suspended account or device cannot obtain a session through a bound email address.
- An email-binding code can only be used by the account that requested it; another account cannot redeem the same code.
- Email codes for sign-in, binding and account closure are strictly single-use: when the same code is submitted concurrently, only one attempt takes effect. AI recheck approval is now single-use as well, so it cannot be replayed to bypass content review.

### Security: hardened administration and request protection

- The control panel's second-step key verification now covers all administrative writes, including work relationship changes, author attribution, full-site recalculation, database maintenance, backup listing, and sub-administrator creation and removal.
- Rate limits for sign-in, registration, code delivery, renaming and submissions now count accurately under concurrency instead of letting simultaneous requests through together.
- Work-page fetching and redirects verify at every hop that the destination is a public address, preventing a legitimate entry point from being steered into an internal or cloud metadata address.

### Configuration and maintenance notes

- No new user-facing settings and no database schema update are required; the key-file integrity manifest has been re-signed so the control panel's file check matches this release.

## 27.01.01.2 · 2027-01-01 (Furl Sails)

### Security: packaged switch-off for edge diversion

- A command-line switch-off entry is now shipped in the site root so the site owner can disable edge diversion after service restoration without relying on developer-only tool files. Non-command-line access is refused, while the permanent random-subdomain to static notice redirect stays in place.

### Configuration and maintenance notes

- No new user-facing settings and no database schema update are required; the key-file integrity manifest has been re-signed so the control panel's file check matches this release.

## 27.01.01.1 · 2027-01-01 (Hidden Crossing)

### Security: quota-free breaker diversion

- When the site enters protection, requests are diverted at the edge to a freshly generated temporary address, which then permanently points to an independently hosted static notice page. The whole chain never returns to the origin host, so it consumes none of the host's daily click quota.
- The temporary address changes on every activation, and the notice page is hosted separately, preventing quota exhaustion during protection and reducing repeated hits. Visitors see the complete explanation page instead of a blank screen or an error.
- Once service is restored, the diversion can be switched off in one step while the permanent notice redirect stays in place. If the edge channel is unavailable, the existing origin-side protection still acts as a fallback without affecting recoverability.

### Configuration and maintenance notes

- No new user-facing settings and no database schema update are required; the existing database connection, certificate configuration and backup policy remain in effect.
- A new runtime configuration entry for edge diversion has been added and covered by the key-file integrity check, so the control panel's file check matches this release.

## 26.12.29.1 · 2026-12-29 (Twin Stars)

### Appearance: two more providers on the acknowledgement wall

- The provider wall on the "About" page adds the official marks of **TiDB Cloud** and **Moonshot AI**, bringing the list to thirteen providers in no particular order.
- Both marks follow the site's transparent horizontal logo format and the existing two-step interaction (tap to enlarge in color, tap again to visit the official site); they remain legible in both light and dark themes.

### Configuration and maintenance notes

- No new server settings and no database schema update are needed; the existing database connection and certificate configuration stay in effect.
- Both logos are served locally with the site and covered by the key-file integrity check, so the control panel's file check matches this release after a full package replacement.

## 26.12.28.1 · 2026-12-28 (Fivefold Radiance)

### Appearance: five-tab bottom bar and centered add-work button

- The bottom bar now has five tabs: "Home", "Rankings", a centered "+" add-work button, "Chat", and "Mine", evenly spaced.
- Tapping "+" enlarges the button and expands from its center into the work submission page. Inside the submission page the plus turns into a close icon, and tapping it again closes the page and returns to where you were.
- The bar now uses a solid, opaque frosted surface with no dependence on backdrop blur, so scrolling text and icons never show through or mix with the tabs. Bottom scroll space was increased so the last card rests fully above the bar.

### Appearance: personalized feed preview on Home

- A new "Home" tab hosts the planned personalized feed (recommending works based on votes, bookmarks and browsing preferences).
- While the feed is being built, Home shows a glassmorphism "In Development" preview with planned directions and quick buttons to Rankings and Chat. Visiting the home URL directly also works.

### Appearance: account management and avatars on Mine

- A new "Account Management" card appears on the Mine page, and tapping the profile picture also opens avatar settings.
- Change your avatar by uploading a JPG, PNG or WebP image (automatically cropped to a square with a preview before confirming), by tapping "Randomize" to cycle through geometric icons, or by resetting to the default. The new avatar shows consistently in comments, chat and profile views.
- Username editing is also grouped into the card (the pencil icon beside your name still works).

### Security: self-service account closure (soft delete) and login protection

- Self-service closure lets you verify either with your **login password** or with a **code sent to your linked email**, after typing a confirmation word.
- Closure is a soft delete (flag only, no physical row removal): your public works, comments and messages stay on the site, while your username and linked email are released so others can later register or link them.
- The password hash and every active login credential are invalidated immediately, and a sub-administrator's role is removed, so the closed account can no longer sign in.
- Fixed an issue where mistyping the verification password or code during closure could be mistaken by the client for an expired session and log you out. Errors now show a message while keeping the dialog and your session open. The owner admin account cannot self-close on the page.

### Documentation and localization

- "Features", "User Agreement" and "Privacy Policy" in Chinese and English now describe the five-tab bar, avatar changes, self-service rename and self-service closure, replacing outdated statements that usernames could not change or closure was not self-service.
- English and Japanese interface strings for all new features are included.

### Configuration and maintenance

- No new server configuration keys are introduced. The site continues using TiDB Cloud, and replacing all files keeps your existing connection and certificate settings.
- After upgrading, the database automatically runs a small additive schema update (columns for the closure flag and avatar storage) without affecting existing data or requiring manual commands.
- The critical-file integrity manifest is refreshed so the admin file check matches this release.

## 26.12.27.1 · 2026-12-27 (Crystal Breeze)

### Appearance: Liquid Glass becomes Glassmorphism

- The skin formerly called "Liquid Glass" is renamed to Glassmorphism in both name and description. Surfaces now rely on frosted translucency, soft light transmission and fine edge highlights; blue-purple gradients on buttons, the announcement bar, your own chat bubbles and the brand name are replaced with solid and tinted glass.
- Cards, the top bar, bottom navigation, side drawer and dialogs share layered glass materials. Dialog backdrops are blurred more deeply, dark mode gains stronger top highlights and floating shadows, and contrast is improved for segmented buttons, category chips and secondary text.
- The backdrop combines low-saturation warm and cool light blobs with a very faint fine grid, creating soft depth through frosted cards. MD3, Pixel, Sketch and Brutalist skins are unchanged.

### Appearance: complete two-layer icons

- Built-in icons across the site are redrawn as two-layer vector icons (crisp outline, soft backing tint and solid accents) for a more detailed and consistent look, while custom theme icons remain supported.
- Added icons for like, block, unblock and chevron-right. Unranked covers without artwork get a placeholder icon, reputation shows a star, and ranking rows end with a navigation arrow.
- The ranking segmented control now has four equal-width tabs with a sliding pill. Category filters become a single horizontally scrollable row of capsules with text first and a numeric badge after it, instead of wrapping untidily. On narrow screens author names stay on one line instead of wrapping vertically character by character.

### Appearance: rebuilt work detail hero

- Title, category, author and current rating now sit at the top of a single hero card in clear order.
- The like button and vote-count capsule moved from the bottom of the page up into the first screen, within easy thumb reach.
- The six-dimension radar chart now labels all six dimensions in Chinese and uses the theme accent color, paired with an animated total score, score-scale note and personal best capsule.
- Six-dimension details are now glass tiles showing name, grade, score and a proportional progress bar. The back button and link button use matching glass pills.

### Motion: smoother screen and tab transitions

- Switching ranking boards now moves a sliding pill smoothly across tabs instead of jumping between buttons.
- Browsers without native page transitions get a fade-and-rise screen transition when switching boards, chat, profile or opening a detail page.
- On screen switches and back-cache restores, the first cards enter in a gentle stagger, working alongside the existing shared cover transition.

### Motion: voting and comment feedback

- Liking a work immediately switches between outline and solid double-layer hearts, rolls the vote number smoothly and releases small particles. A subtle bar indicates submission in progress and state rolls back on failure.
- Comment likes now use a double-layer heart bounce with count sync, fixing an old bug where clicking replaced and hid the heart icon with plain text.
- Posting comments and replies now updates silently without flashing loading skeletons: new items automatically expand their thread, scroll smoothly into view and highlight in. Reply dialogs use the new glass style, and deleting a comment plays a collapse fade before removal.

### Motion: livelier chat sending

- Sending a message makes the paper-plane icon fly out and return cleanly.
- Your own world-chat messages appear optimistically with a gentle rise and a soft progress sheen, then settle smoothly once delivered. New bubbles pop in softly, and the first load brings messages in as a group.
- AI private-chat sending and waiting bubbles gain soft entrance animations, and legacy spinning loading icons now breathe in opacity instead.

### Configuration and maintenance

- No new configuration keys are introduced. The site has used TiDB Cloud since 26.12.24.1, and replacing all files keeps your existing TiDB connection and certificate settings working.
- The critical-file integrity manifest is refreshed, fixing false "file mismatch" reports in the admin integrity check after previous upgrades.

## 26.12.24.1 · 2026-12-24 (New Foundation)

### Configuration: database migrated to TiDB Cloud

- The site's database has been migrated to TiDB Cloud (both the main database and the administrator credential database). Existing business data, user accounts and administrator settings were carried over intact, so passwords and previously encrypted data continue to work.
- Database connections now use TLS encryption with server certificate verification, preventing plaintext transmission to the remote database.
- Server settings were updated with the full set of security and circuit-breaker options. The public sample configuration is updated accordingly and contains no real site credentials.

### Code: TLS support for database connections

- The database connection layer now supports optional TLS settings, server certificate verification and a bundled official root certificate. Setups that do not enable TLS behave exactly as before.

### Code: compatibility with TiDB parameter typing

- Pagination and offset placeholders in database queries are now bound as integers when used in LIMIT clauses, matching TiDB's stricter parameter typing for native prepared statements and preventing pagination errors.

## 26.12.22.1 · 2026-12-22 (Edge Formation)

### Security: edge protection via Yanzhen

The site now integrates the self-made open-source "Yanzhen" edge protection. When abnormal traffic hits the threshold, the edge serves a static notice page and keeps requests away from the origin. Recovery is manual and requires administrator confirmation; it never reopens automatically.

### Interface: redesigned breaker notice

The breaker notice follows the site's original visual language and now states the request peak, suspected attack, administrator contact and manual recovery rules, plus seven Q&A entries. Mobile scrolling and content clipping were fixed.

### Record: three-wave 12·14 archive

The 12·14 entry in "Remember History" was rewritten as a complete three-wave review, marked as severe with attacker alias 4RCH1T3CT identified, and includes cumulative downtime up to the time of writing.

## 26.12.19.4 · 2026-12-19 (Mend the Fold)

### Security: redacted origin details from the 12·14 incident record

- The 12·14 record in "Remembering History" no longer includes the attribution that exposed the site's origin address; that address and its fingerprint have been removed from the public text so it cannot help an attacker locate the origin.

---

## 26.12.19.3 · 2026-12-19 (Forewarned, Forearmed)

### Added: back up the site to a database from the control panel

- A new "Back up to database" section in the control panel's backup area: once target databases are filled in under the server configuration (MySQL and SQLite are both supported; one or two targets can be set), one click writes the whole site directly into the target databases.
- The contents match the exported SQL file, and the source can be the main database, the admin credential database, or both. Each run replaces tables in the target that share a name with the source tables and leaves other tables untouched. Backups contain account and comment data — keep them safe.

---

## 26.12.19.2 · 2026-12-19 (Clearing the Clouds)

### Remembering History: the 12·14 record rewritten from the complete evidence set

- The 12·14 attack record in "Remembering History" has been rewritten from the completed evidence package: both waves are analysed together, with the eight Cloudflare views, three host suspensions, hourly server-side traffic, interface enumeration, admin login attempts and hashed-IP enumeration listed item by item.
- Two new sections cover the attacker profile and legal responsibility. The record explains that the monitoring panel showing no alarm was a truncated export, not an absent attack, and corrects the earlier overstatement that equated two IP sets with the attacker.

### Note: restoration and update schedule

- The hosting account has been reactivated; the temporary CDN access restriction is kept during the investigation. The site is expected to return around Sunday this week together with a major update — the security changes made during this period have so far only entered the code repository and have not been deployed.

---

## 26.12.16.4 · 2026-12-16 (Nothing Left Out)

### Improved: the sitemap now covers every public page

- The sitemap (sitemap.xml) now lists the rankings, submit, world chat, me, about, history and each attack record, the theme directory, today, thanks, notices, feedback, and every public document.
- Work pages are weighted by rank: the top 20 come first with higher priority, and all remaining works are still listed.
- The me, world chat and feedback pages are no longer marked noindex, keeping them consistent with the sitemap.

---

## 26.12.16.3 · 2026-12-16 (Adapt to the Adversary)

### Hardening: the breaker now recognises the three attack signatures separately

- Each of the three past attacks gets its own trigger: concentrated sign-ups in a short window (11·14 watering type), repeated admin-API calls or bulk deletions (11·3 intrusion type), and a projected overrun of the daily request cap at the current pace (12·14 slow-burn type).
- Any hit puts the site into read-only mode (site files moved into a random directory, root keeps only an explanatory page), without waiting for the host to suspend the account.

---

## 26.12.16.2 · 2026-12-16 (Doors Closed)

### Hardening: on a trip, all site files move into a random directory

- When the breaker trips, the site is no longer just replaced by a static entry page: all site files are moved into a 32-digit random directory that refuses all outside access, and the root keeps only an explanatory page.
- From then on no address runs any program or answers any API; recovery is still done manually by the site owner through the host's file manager or FTP.

---

## 26.12.16.1 · 2026-12-16 (Past Lessons, Future Guides)

### New: "Remembering History" adds the 12·14 attack record

- "Remembering History" has a new record for the 12·14 incident: from late on 14 December 2026, a flood of automated requests exhausted the site's daily request quota within hours; the host suspended the site at 05:30 on 15 December, and it came back at 18:40 on 16 December.
- The conclusion differs from 11·3: there was no intrusion, no data or files were lost, nothing was added or removed, and the only resource affected was the daily request quota.
- "Remembering History" is an archive page that records each attack as its own entry: 12·14 sits alongside 11·3 and 11·14 as separate pages with their own discussions, not appended to or merged with one another.

### Hardening: protecting the daily request budget

- The site now switches itself to a read-only page before the day's request count approaches the host's daily limit, instead of being suspended by the host as happened on 12·14.
- The existing per-minute rate protection is unchanged (a short burst still trips it at once); this layer covers the "low rate, long duration" case that slowly uses up the daily quota.

---

## 26.12.14.1 · 2026-12-14 (Renewed Daily)

### Renaming is now a regular feature

- Changing your own username under "My" no longer needs an invite code: tap the pencil icon next to your name and enter the new name.
- The rules are unchanged: 2-64 characters, no line breaks or decorative characters, must not duplicate an existing username or a reserved name, must pass content review; at most 5 renames per account per hour.
- The "beta invite codes" section in the admin panel stays, for future beta features.

---

## 26.12.13.9 · 2026-12-13 (In Peace, Think of Danger)

### Hardening: marking where access came from

- Access records now carry a source mark: requests made with a previously used credential are flagged separately, and the admin panel shows the count at the top.
- Each record also gives the entry that was hit, the referring page and the client identifier, so a single person can be recognised across log lines.

---

## 26.12.13.8 · 2026-12-13 (Careful at the End as at the Beginning)

### Fixed: a different author does not mean a derivative

- During automatic merging, a different author only becomes a branch when the model explicitly says "derivative". If it says "update", or only the titles look alike, the work is treated as suspected misattribution: a file is created but the work stays unlisted, marked as pending authorship.
- Pending works can be resolved in the admin panel ("pending claims") by searching the author and assigning; the relation can also be changed in "work file".
- Works whose relation was locked by an admin are no longer changed by automatic merging.

---

## 26.12.13.7 · 2026-12-13 (All Things Grow Together Without Harming One Another)

### Works and releases are now separate

- A work has a stable identity; each publication becomes a release under it. Updating a work no longer produces several unrelated entries.
- The work page gains a "work file": release history (latest 5 for visitors), branches ranked by score, likes/collects with the data timestamp, and the fork count.

### Duplicate detection and branches

- Titles are tokenised with the tokenizer of DeepSeek open models (vocabulary only, no model call), candidates are retrieved by tokens, and a model decides whether it is a new release of the same work, a derivative, or a new work.
- Branching uses four signals: different author, different link host, different comment-stripped code fingerprint, model judgement. A different author is always treated as a branch, so nobody's work is merged under someone else's name.
- A derivative becomes its own branch under the original; branches of branches work too. Admins can change or lock the relation, and locked works are no longer touched by automatic merging.

### Two entries on the submit page

- New work: unchanged, with a duplicate-detection hint.
- Update an existing work: pick the target, choose "new release" or "derivative"; the second review only blocks clear misattribution, and derivative review is more lenient.

### Admin panel

- New "work file": see all releases and branches, rename, attach/detach as a branch, lock the relation, and merge historical data in batches.

### Other fixes

- A new user's IP location is no longer blank: when voting yields no province/city, the best source is used; if every source fails, Cloudflare's country header is used.
- The About page now links the GitHub repository and the beta community group (Yuanbao Pai 409-134-966, invite code 20268).

---

## 26.12.13.6 · 2026-12-13 (The Name Is the Guest of the Reality)

### Claim comment now speaks as the submitter

- The comment is posted from the submitter's account, so it no longer speaks as a site assistant. It now says "I submitted this work to Kimi Game Rank, and the signature read ...", so the author does not mistake it for an official message.
- The words "Kimi Game Rank" are now a hyperlink to the site; the request carries only the URL, no extra ID field.
- The admin panel now has a "pending claims" list: view works without confirmed authorship, search an author and assign, which lists the work immediately.
- Everything else is unchanged: work title, claim link, 3-day validity, QR scan without registration.

---

## 26.12.13.5 · 2026-12-13 (If Names Are Not Correct, Language Will Not Flow)

### Claim wording and validity window

- The claim comment now names the specific work and reads like a person from the site: it first explains that someone submitted this work and what signature it carried, then gives the link.
- The claim link is now valid for 3 days instead of 7. Works not verified in time stay unlisted, and the author note records "claim link expired" for later review.

---

## 26.12.13.4 · 2026-12-13 (Sunlight Is the Best Disinfectant)

### New: normalised authorship

- A work's author is no longer assumed to be whoever posted it. The site reads the page title, description, signature and comments, then asks a model whether the work is original, derivative, or someone else's work presented as one's own.
- Original and derivative works are listed right away (derivative goes to the Derivative board). Misattributed works are stored but stay unlisted until authorship is confirmed.
- The original author is extracted from the text when possible, otherwise the submitter fills it in. Either way the site asks whether that author is a Kimi community user.
- If yes, the submitter's own login is used to search and confirm the account, with avatar and name shown; picking from a list is also supported.
- If not, the work is listed under the external author name provided.

### New: one-click claiming

- After confirmation, a claim comment is posted as the submitter under that author's latest post, with a one-time link valid for 7 days.
- The link verifies identity with a Kimi App QR scan: only whether the scanned account matches the claimed author. No site account is needed and no login state is stored.
- On success the signature becomes the original author and the work goes live.

---

## 26.12.13.3 · 2026-12-13 (Nip Trouble in the Bud)

### New: non-code security status page

- The About page now links to a standalone site security status page.
- It checks every 6 hours: DNS answer consistency, DNSSEC, HTTPS certificate validity, domain validity and transfer lock, HTTPS enforcement and HSTS/CAA.
- Certificates or domains near expiry turn amber, critical ones turn red; no email dependency. Failures are also recorded in the repository.
- Checks run on a GitHub Actions schedule, showing what the host, the DNS provider and the registrar each cover.

---

## 26.12.13.2 · 2026-12-13 (Rain in Season)

### Fixed: occasional database disconnects during AI answers

- During long generations the connection could be dropped by the server's idle timeout. It now reconnects and retries once, so raw messages such as "SQLSTATE ... 2006" never reach the chat.
- The session timeout is relaxed when a connection is opened, making drops less likely mid-answer.
- If it still fails, the user sees one plain sentence plus a reference code; the original error goes to the log only.

### Error messages that sound human

- Offline, timeout, unreachable services, quota exhausted, expired login and incomplete input now each get a clear message that says what to do next.
- Server-side failures are unified as "one sentence + a code"; no database or code-level text is shown on the page.
- Terse phrases such as "unknown action" and "parameter error" were replaced as well.

### Fixed: thinking and tools restored in true order

- When reopening a past conversation, reasoning blocks and tool cards now appear in the order they actually happened. Previously all reasoning came first and all tools after.
- Old records still display normally.

---

## 26.12.13.1 · 2026-12-13 (Clouds Part, Moon Appears)

### Fixed: server error on the "Mine" page (second pass)

- Removed a return-type declaration that PHP 7.0 cannot parse, so older PHP no longer fails to load the file.
- Geolocation now has an overall safety net: if the database or any external service fails, only the location field stays empty and the error is logged; the whole page is never turned into a server error.
- The previous speed-up is kept: domestic addresses return in about 3 seconds, then come from cache.

---

## 26.12.12.9 · 2026-12-13 (Spring Beyond the Sick Tree)

### Fixed: server error on the "Mine" page

- The cause was a slow geolocation lookup: every source was translated field by field, so one lookup could take 13 seconds and the page timed out.
- Voting now uses the original text and only the final result is translated once; a lookup takes about 3 seconds, and domestic addresses usually trigger no translation at all.
- The parallel wait budget and per-source timeout were tightened, so one slow source no longer holds up the whole page.

---

## 26.12.12.8 · 2026-12-12 (One Floor Higher)

### Security and performance updates

- Added Baota DNS test: A 99.76%, AAAA 98.56%, MX 99.73%, TXT 99.24%, NS 99.50%, CNAME 0.24%.
- The DiagnoSEO report is now self-hosted as a PDF inside the site; tapping the badge opens the report file directly.

---

## 26.12.12.7 · 2026-12-12 (A Village Beyond the Willows)

### Security and performance updates

- Added Baota SSL certificate inspection (best rating) alongside the speed test item.
- Every item now shows the version it was added in and the detection time, for easy comparison.
- robots.txt slimmed down: internal directories are no longer listed, so security scanners do not treat it as leaking sensitive paths.
- `unsafe-eval` removed from the content security policy (the site uses no eval); the exemption needed by inline scripts is kept.
- CAA and DMARC records are both present; the earlier report reflected an older scan.

---

## 26.12.12.6 · 2026-12-12 (Always a Step Further)

### "Security and performance" redesigned on the About page

- The four testing services are now official badge cards: MySSL A+, Baota speed test 87.78%, ScyScan B, and DiagnoSEO C (64 points).
- Four columns on desktop, two on mobile; tap any badge to open the original report.
- The DiagnoSEO findings are included: TLS, HSTS, anti-clickjacking and security.txt pass; remaining items are the inline exemptions in the content policy and sensitive paths listed in robots.txt.

---

## 26.12.12.5 · 2026-12-12 (Gold Comes Only After Hard Sifting)

### Hardened security headers (per the ScyScan report)

- The Content-Security-Policy now allows Cloudflare analytics and verification components, so the analytics script is no longer blocked by the policy.
- Anti-clickjacking headers are confirmed on every page (the site cannot be embedded by other sites).
- The two medium findings in the ScyScan report (missing CSP, missing anti-clickjacking header) are addressed by these changes.
- The low finding "Unix timestamp disclosure" only exposes a time value in a response and is not exploitable; the informational items are normal characteristics and are left as is.

---

## 26.12.12.4 · 2026-12-12 (Undeterred by Passing Clouds)

### New "Security and performance" section on the About page

- MySSL rating A+ with a QR code; scan or tap to see the full report.
- Baota speed test success rate 87.78%; tap to see the per-node details.
- ScyScan security grade B; tap to see the third-party report.
- All three come from third-party platforms and change with site configuration and network conditions.

---

## 26.12.12.3 · 2026-12-12 (Gold Only After the Sand Is Washed)

### Faster first paint

- The main front-end script is now minified, about one third smaller; first paint is faster on slow and mobile networks.
- The analytics script now loads deferred, so it no longer competes with first paint.

### Security and access

- The site now accepts TLS 1.2 and above only and enables HSTS; TLS 1.0/1.1 are disabled.
- SPF and DMARC records were added, so nobody can send mail pretending to be this domain.
- A security.txt was added: report security issues through the in-site Feedback page or a GitHub Issue, not by email.
- The anti-abuse policy now challenges only write operations and APIs: normal browsing is no longer slowed by challenge pages, while scripted requests are still blocked; the global rate limit was tightened.
- Everything else is unchanged from the previous release.

---

## 26.12.12.2 · 2026-12-12 (Fresh Water from the Source)

### Review now scores instead of vetoing

- Pre-publication review of comments and messages no longer blocks on any single stage; signals are scored and content is blocked only when the total reaches the threshold. A single weak signal is just a note. The blocked message and the appeal route are unchanged.
- The second text stage now analyses the original text for sensitive words instead of translating into English first — one less distortion and one less external call.
- Image review has three stages: a basic check (illegal code and similar), text recognition followed by a violation judgement, and a picture check. Ordinary images only go through the first two; the metered picture check is used only when the verdict sits in the middle and the vision model is also unsure.
- Image text recognition uses free channels first, and a metered channel only when all free ones are unavailable.

### More accurate IP geolocation

- Geolocation now queries five sources in parallel and takes the weighted majority; one failing source does not change the result.
- Foreign place names are translated into Chinese before counting.

### AI assistant

- Weather now supports forecasts, hourly, minutely precipitation, life indices and multiple languages.
- Web search can be limited by site, file type, sort order and time range, with paging.
- When someone posts a picture in World Chat, the assistant reads the text in it first; it can also see its own earlier replies and stops repeating itself.

### My page

- After binding an email, a small avatar generated from the email hash appears left of the address.
- Administrators can see, directly on My page, the external-service credits used by the site this month and the latest quota returned by the provider (read-only; there is no field for entering a key).

### Credits

- UApiPro added to the service providers list.

---

## 26.12.12.1 · 2026-12-12 (A Thousand Miles in Search)

### New: find works by author

- Both the admin panel's work collection area and the public submission page now support finding works by author: search for a community user first, then browse that person's works.
- The author's work list loads page by page: the panel pulls the next page when you scroll to the end, and the submission page has a "Load more" button.
- The original keyword search for works is kept intact; the two modes switch with one tap and do not interfere.

### Other

- The in-repo research document on Kimi community APIs has been updated to the latest version; the older draft was removed.

---

### Work link recognition

- deed.page and html2.link are registered as work hosts: links on these domains are no longer treated as hop pages to be replaced and can be used directly as work sources.
- Both are also strong platform-share signals: a link to them inside a hop page is recognised as the real work address.
---

## 26.12.12 · 2026-12-12 (No Need to Look Outside)

### Fixed: no more route probing for human verification

- All Cloudflare reachability probes, on both the server and the client, have been removed. Server-side probing gave wrong answers when the server could not reach Cloudflare, and client-side probing used a different path from real script loading; having both decide the fallback only made them disagree.
- Falling back now depends on one thing only: the verification script still fails to load after three retries, or the component fails to render. The backup challenge is issued as usual, regardless of any probe result.
- The option to switch to the backup challenge after eight failed attempts is unchanged.

### Fixed: provider logos now use two-step clicks

- First tap: zoom in and show colours. Second tap: open the provider's official site.
- It resets after about a second and cancels the pending navigation; Enter / Space work the same way.
- The on-page hint now reads "tap once for colour, tap again to open the official site".

### Fixed: the terms can be read without agreeing first

- Previously you could not read the Terms of Use or Privacy Policy until you had agreed to them — but you need to read them before deciding. That was a loop.
- The two links in the consent window now open the documents directly, with no need to tick anything first. Reading them writes no consent record and starts no statistics collection.
- Moving from a document page to another part of the site still brings up the consent window.

### Fixed: slow visit ranking in the control panel

- The visit ranking used to group and sort every visit record each time it was opened, and the panel polls every 60 seconds — the more records accumulated, the slower it got.
- It now runs a lightweight count first: if nothing changed, the cached result is returned; if it did, the ranking is recomputed. Results are cached for ten minutes.
- The ranking is no longer part of the polling cycle; it loads when you open the panel or trigger a manual update, and reuses the result within the same page session.
- In a local test with 30,000 records, the full grouping took 49.4 ms on average versus 30.3 ms for the count check, with no grouping query at all on a cache hit.

---

## 26.12.11.1 · 2026-12-11 (Stones from Other Hills)

### Added: service provider credits

- The About page now has a "Service providers" section: ima, DeepSeek, DNShe, InfinityFree, Let's Encrypt, Google Trust Services, GitHub, Cloudflare, jsDelivr and UNPKG.
- Each provider has a horizontal logo made from its own official mark (transparent PNG, uniform horizontal canvas), shown at its intended proportions. The page states that the order carries no meaning.
- Logos are black and white by default; tap one to see its colours and a slight zoom, which resets after about a second. Two columns on mobile, three on wider screens. Devices that prefer reduced motion skip the zoom.

### Added: policy links in My page

- The My page now has a "Terms and information" section linking to the Terms of Use, the Privacy Policy and the About page.

---

## 26.12.11 · 2026-12-11 (Two Stars Shining Together)

### Added: two memorial-day themes

- Lu Xun Memorial Day (19 October): paper white and ink black, with the outline of a pen. The notes in all three languages cover what he wrote, the commemoration that readers and researchers have kept up year after year, and where to start reading today.
- John Rabe Memorial Day (23 November): plain white and the safety-zone badge. The notes cover how the safety zone was improvised, where the commemoration came from, and the different names used in different languages for these events.

Each theme has its own colours, icons and decoration, follows the light/dark setting, appears automatically on its date and stays out of the way otherwise. Interface strings and notes in Chinese, English and Japanese are complete.

### Added: terms consent and cookie choices before access

On the first visit a window appears (with a hand-drawn cookie illustration). You must tick both the Terms of Use and the Privacy Policy, then choose whether to allow "preferences" and "statistics" cookies. Both terms must be ticked to continue; "Disagree" takes you back to the previous page.

- Necessary cookies keep sessions, sign-in and security working. They are exempt under Article 5(3) of the ePrivacy Directive, always on and cannot be switched off. The other two groups are off by default and never pre-ticked.
- The consent record carries a timestamp and the policy version; a policy change asks you to confirm again.
- You can reopen the window at any time from the About page to change or withdraw your choices — withdrawing is as easy as agreeing.
- Until you agree, the site writes no sign-in token or device identifier locally and starts no statistics collection.

---

## 26.12.10 · 2026-12-11 (Prepared for Anything)

### Fixed: a dead end when the verification component fails to load

- When the verification component cannot load, the page no longer stops at "check your network, click to retry". The script now retries three times (with cache-busting, so a bad cached response is not reused). If all three fail, it switches to the backup challenge automatically, with no manual step.
- A pass from the backup challenge is now accepted in all three places: sign-in, sign-up, and the access gate. The gate page previously hardcoded the verification type to Cloudflare, so even a completed backup challenge could not pass; it now submits the type actually used.
- The gate page itself also gained the same three retries and backup-challenge fallback, instead of offering only "refresh and retry".

### Fixed: false negatives in the route probe

- One of the probe URLs was a speed-test endpoint that took 2.68 seconds in testing, above the 2.6-second timeout, so it was almost always counted as unreachable. It has been replaced with a lightweight URL, the timeout widened, and each failed route retried once to ride out network jitter.
- The probe result now only picks the wording of a message; it no longer decides whether to fall back. Whether the real script loads is the reliable signal.

---

## 26.12.07.1 · 2026-12-07 (Ready to Take Advice)

### Updated: the credits on the About page

- Added hunyuan-4-flash to the list of models under "Planning and production".
- Added mc小叶 to the acknowledgements. On the credits board this is still counted as one person, with the alias shown alongside the name.

---


## 26.12.07 · 2026-12-07 (Telling True from False)

### Fixed: external resource failures now show their real source in the error log

- Failed loads of fonts and other resources served by outside providers now include the provider's domain, so it is clear whether the problem is outside the site or in a site file.
- Previously such entries showed only a path, which made an outside font failure look like a broken file on this site.
- This changes reporting clarity only; how pages load and display is unchanged.

### Fixed: no more random sign-outs or duplicate devices

- Refreshing the page no longer adds a second "yourself" entry to the device list; one login now occupies one device row.
- When the device limit evicts an older device, it no longer invalidates a login that is still in use elsewhere — the cause of being signed out a few minutes after login.

### Improved: switch to the backup challenge when the verification channel is unreachable

- The client probes five independent routes (the script, the verification domain, the official site, and others). If at least 60% are unreachable, it switches to the backup challenge automatically.
- After eight failed attempts, a switch-to-backup option appears on its own; the first failure is left alone.

### Fixed: error messages no longer blame the wrong thing

- Failed loads of outside fonts and scripts no longer put a red "page script error" banner on the page; they have their own fallbacks.
- A failed verification component gets its own message instead of being mixed up with site script errors.
- A wrong username or password no longer shows up as "verification failed".

### Other: www is redirected to the main site

- Visiting the www form of the main domain now redirects (301) to the canonical address without www.

---

## 26.12.06.3 · 2026-12-06 (Things Well Understood)

### Reworked: the MD3 skin now uses mdui's official design system

The Material Design 3 skin is no longer drawn by the site itself. It is wired directly to mdui, an open-source implementation of Material Design 3: colour roles, corner radii, elevation, type scale and motion curves all come from mdui; the stylesheet is loaded from a CDN and no copy is kept on the site.

- Every component on the site follows these official tokens, at 100% coverage (a self-check script verifies each one and must pass before packaging).
- The accent colour is still yours to choose (purple, blue, green and so on); the remaining colour roles use MD3's neutral scale.
- Dark mode is driven by mdui's official dark tokens rather than simply darkening the light theme.
- Shapes follow the MD3 spec more closely: 28px card corners, 12px buttons, small top corners on inputs, and switches at the official proportions.
- If the mdui stylesheet cannot be fetched, the skin falls back to built-in values and still displays correctly — no blank page or broken layout.

---

## 26.12.06.2 · 2026-12-06 (Seeing the Depths)

### Three fixes from user reports

- **"This page does not exist" after submitting a work**: after a successful submit the page jumped to the work's detail page, but it used the work's share code (a string of letters and digits) as if it were the page number, so the page could not find it. It now jumps with the real work id. The daily upload allowance was also raised from 2 to 5.
- **Logging out one device logged the user out everywhere**: the check for "which device is this one" also matched the "online" and "recently active" labels, so logging out any device cleared the current session too. The current device is now marked separately, and the "log out" button appears only on the other devices; to end the current session, use the "log out" button at the bottom of the page.
- **Rank number not centred in its circle**: the circle used two style rules, and the one centring the number was overridden by a later icon rule of the same name. The two are now separate, and the number sits in the centre.

### Thanks

These three came from Leaf (mc小叶) and OhShare, and are now on the acknowledgements board.

---

## 26.12.06 · 2026-12-06 (Names Make It Clear)

### Rewritten: all 118 festival descriptions in English and Japanese

The Chinese texts are unchanged. All 118 English and Japanese descriptions (59 festivals × 2 languages) have been rewritten. The aim was to remove ambiguity and one-sided framing, so that readers of either language meet facts they can check directly.

- Where the Second Sino-Japanese War is involved, both names now appear side by side: the international term and the Japanese one. September 18 (Mukden Incident / 満州事変), July 7 (Marco Polo Bridge Incident / 盧溝橋事件), Nanjing (Nanjing Massacre / 南京事件) and Japan's surrender (V-J Day / 終戦の日) are all handled this way.
- Where figures differ, the source of each is given rather than one number presented as final. For Nanjing, the memorial authority's figure and the Tokyo Trial's finding are both stated, with a note that historians still discuss the scope.
- Evaluative wording (invaders, savage, blood debt and the like) has been removed in favour of concrete dates, places, documents and people.
- The Japanese texts are written for Japanese readers rather than translated line by line from Chinese, avoiding standpoint words such as "our country" or "the enemy".
- The layout is mixed: four- and five-section pieces side by side, and closing sections no longer end on the same summary formula but usually on a concrete detail.

---

## 26.12.05 · 2026-12-05 (Many a Frost and Winter, Continued)

### Rewritten: all 59 festival descriptions in three languages

Every one of the 177 descriptions in "About Today" (59 festivals × Chinese, English, Japanese) has been rewritten. This release changes content only — dates and appearances are untouched.

- Each description now centres on one concrete story: why sugar is smeared on the Kitchen God's lips, what happened after Mulan ate the offerings, who drew the Milky Way at Qixi, the eight things in Laba porridge, how turkey ended up on Thanksgiving.
- Missing detail has been filled in: lunar festivals explain their origins and season, memorials give specific years, people and scenes, international days explain how they began and one example worth remembering.
- The layout is no longer uniform: chronological, object-led, question-and-answer, or observed from the sidelines. Between four and seven sections each.
- A small kaomoji decoration sits in each description, placed to suit the tone rather than stamped on by template.
- Passages repeated across several descriptions are gone; each one now belongs to its own day.

### A factual correction

The National Memorial Day description now includes the news of December 3, 2026: Nanjing Massacre survivor Ruan Dingdong died aged 89, leaving 19 registered survivors alive, according to the Memorial Hall.

---

## 26.12.04.2 · 2026-12-04 (Iron Walls and Boiling Moats)

### New: origin and replay protection for writes

- Write requests forged from another site are rejected; normal use inside this site is unaffected. When origin information is missing (for example an in-app browser), the request is allowed so nothing breaks.
- The same submission counts once within a few minutes: on a slow network, repeated taps receive "already submitted" instead of running twice — no double quota use and no duplicate posts.
- New security response headers stop these pages from being embedded elsewhere, block base-tag hijacking, and disallow plugin objects.

### New: injected-script detection

On startup the page checks for foreign scripts. If any are found it records and warns, without blocking the page — a false positive would cost more than it gains.

### Note

None of this changes normal use. If a legitimate write is ever blocked, the site owner can turn the checks off temporarily.

---

## 26.12.04 · 2026-12-04 (Many a Frost and Winter)

### Fixed: every session showed as a guest

Session tracking covers all sessions, not only the ones with errors. The reporting channels (sendBeacon and XHR) carried no sign-in credential, so the server could not tell who was behind a session and recorded every one as a guest — administrators included.

Reports now carry the same sign-in token, which the server decodes to show the real account; the placeholder id in administrator tokens is resolved to the actual user row. Names supplied by the page itself are never trusted.

This applies to new reports; sessions already recorded remain guests.

### Fixed: temporary themes caused an error on the Mine page

When a temporary theme was live, Appearance tried to read the description of a skin that did not exist and the Mine page threw an error. Temporary themes now ship their description with the day's festival data, and the UI has a fallback as well.

### Fixed: force-dark JSON themes still left some cards light

With a theme set to force dark, some cards and components used variables that did not follow the colour mode and stayed white; the first paint also rendered light before switching. Those components now follow theme variables, and the first paint uses the theme's chosen mode straight away.

---

## 26.12.03 · 2026-12-03 (The Yang Returns)

### Fixed: the invite-code box now opens when a regular user renames

Renaming used to submit once first and decide whether to open the code box by looking for the word "invite code" in the error text. Any change to that text — or another check failing first — meant no box, only an error message.

Now renaming asks first whether a code is needed for this account. If it is, the box opens immediately and one submission completes the change. Administrators and accounts whose existing name is already invalid remain exempt.

### New: temporary festival themes (administrators only)

The theme gallery has an admin-only upload area: pick a JSON file or paste one, give it a name, and choose a day (today by default).

It applies across the site on that day and is removed the next. It uses no submission slot, skips review, and never appears in the submission list. Deputy administrators cannot use it. Schedule up to 60 days ahead; keep up to 60 entries.

---

## 26.12.02.2 · 2026-12-02 (Late, and the Snow Looks Likely)

### New: five more themes for late December

- **9 December, December 9th Movement**: faded red with paper yellow, a curled leaflet.
- **10 December, Human Rights Day**: declaration blue with gold, the thin beam of a balance.
- **13 December, National Memorial Day**: quiet grey with one dark red line, a single stem.
- **20 December, Macao Handover Day**: flag green with lotus gold, two simplified petals.
- **25 December, Christmas Day**: Christmas red with holly green, two rotated squares like unlit lights on a tree.

The site now carries **59** festival themes. Each has an explanation in Chinese, English and Japanese (overview, origins, customs, story, theme), switches on for the day and returns to your chosen skin afterwards.

### A note on the memorial theme

It is deliberately the plainest of the set: no patterns, no animated decoration, only grey and a single dark red line. That day does not need decoration; it needs quiet.

---

## 26.12.02 · 2026-12-02 (Ten Thousand Miles of Sky)

### New: four more themes for early December

December is no longer just World AIDS Day:

- **3 December, Int'l Day of Persons with Disabilities**: UN blue with warm yellow, rings left open.
- **4 December, National Constitution Day**: ceremonial red with a gilt hairline, a page outline only.
- **5 December, Int'l Volunteer Day**: volunteer orange with warm light, two offset hearts.
- **7 December, Int'l Civil Aviation Day**: high-altitude blue with cloud white, a tilted wing and a flat cloud.

Each has its own palette, background and edge decoration, switches on for the day and returns to your chosen skin the next day. The "Today" page carries the explanation in Chinese, English and Japanese, five sections each: overview, origins, customs, story, theme.

The English and Japanese section headings for World AIDS Day were also aligned with the other festivals.

---

## 26.12.01.4 · 2026-12-01 (Melting Away)

### Fixed: administrator rename failed and signing out followed

Administrator sign-in carries an administrator identity, not a specific account, and the rename endpoint was looking up that empty account. It always failed, answered "session expired", and the front end treated that as a sign-out — so renaming failed and the session was lost.

Renaming now always resolves to your real account row: administrators can rename themselves, and doing so no longer signs them out. Administrator identity is also pinned to the account, no longer depending on the name being "admin".

### Fixed: the Gomoku check would not load on some networks

When the primary challenge is blocked on a phone, the page switches to the Gomoku fallback. The server used to probe the channel from its own side first and refuse to issue a puzzle if the server could reach it — so the front end had already removed the widget, the server issued nothing, and the page sat on "please refresh".

Fallback puzzles are now issued as normal: whether to degrade is decided by your browser, not by the server on your behalf.

### Fixed: the challenge turned into a notice mid-verification

If the widget was already displayed and being verified, the timeout replaced it with the fallback, which looked like it changed by itself. Now the automatic switch only happens when the widget never appeared; if it is there but slow, you get a "switch to the fallback" link instead.

---

## 26.12.01.3 · 2026-12-01 (Pruned to the Bare Essence)

### Fixed: themes no longer stack

Previously, if a custom theme was in use and a festival theme kicked in, both applied at once: colours, backgrounds and decorations mixed, with card and text colours bleeding into each other.

Now exactly one theme layer exists at a time. On a festival day the festival theme owns it; otherwise your own choice does. Switching to a built-in design style (Liquid Glass and so on) removes the theme layer entirely, leaving only that style — no stale theme hiding underneath.

### New: beta invite codes

The control panel has a new "Beta invite codes" section: pick the project, set how many uses (1-9999), optionally restrict the code to one account, then generate.

The table lists every code with its remaining uses, used/total, who it is assigned to and when it was created. A code with no uses left shows "Used up" and can be revoked at any time. Codes are 12 characters: the first two identify the project (rename = RN), the rest is random.

### New: renaming (beta)

A small pencil icon now sits next to your name on the "Mine" page. Renaming requires 2-64 characters, no line breaks or decorative characters, no duplicate or reserved name, and it must pass content review — exactly the same rules as registration.

Renaming is a beta feature and needs a 12-character invite code; each successful rename consumes one use. Codes are created by an administrator or sub-admin in the control panel and can be restricted to one account. Administrators renaming themselves, and older usernames flagged as non-compliant at sign-in, need no code.

---

## 26.12.01.2 · 2026-12-01 (Kindred Spirits)

### New: World AIDS Day notice and theme

Opening the site on 1 December now switches to a limited-time World AIDS Day theme: a warm white ground, a red ribbon as the only accent, and decorations kept at the edges of the viewport so they never cover the text. The next day it returns to whatever skin you selected.

The "Today" entry in the drawer explains the day in Chinese, English and Japanese, with five sections each: overview, history, observance, story and theme.

### Site address

The website field in the repository settings and the site URL in the built-in theme now point to the current `kimi-game-rank.de5.net`. They agree with `url.txt` at the repository root, the site configuration and all seven READMEs.

---
## 26.12.01 · 2026-12-01 (Shaped by What It Meets)

### Fixed: "user not found" when adjusting someone's submission slots

If an author's account had been deleted, their old submission stayed in the review list, and clicking "Slots" on that row only returned "user not found" with nothing you could do about it.

Such submissions are now marked "Author deleted" and the row no longer shows a "Slots" button. Deleting an account also removes the submissions it left behind, so no unreachable rows remain.

### Submission slots are now freely settable per account

It used to accept only 1, 2 or 3. Three forms are now accepted:

- **0**: no submissions allowed. That account sees "This account cannot submit themes right now" on the submission page.
- **A positive integer**: how many more can be submitted — 10 means 10, with no cap.
- **∞**: unlimited.

The slot line on the submission page follows suit: the single-digit limit is gone, ∞ is shown for unlimited, and the "cannot submit" notice appears when submissions are disabled.

---

## 26.11.29 · 2026-11-29 (A Peach for a Quince)

### A new way to write the version number

From this release, the version is the date: **26.11.29** means 29 November 2026. The leading 26 is the year, so a glance tells you when the release shipped instead of making you work out what "3.82.0" corresponds to on a calendar.

The old 3.x.x numbering showed order but not time: a version from months ago and two releases a day apart looked the same. Dates do not have that problem.

**Old numbers stay as they are**: v3.0.0 through v3.82.0 keep their original form in this changelog; historical entries are not rewritten. If two releases happen on one day, the second one takes a suffix such as `26.11.29.2`.

### New: a contributors board

The drawer menu has a new item, "Contributors", listing everyone who has reported a problem.

The top three stand on a podium — gold in the middle, silver on the left, bronze on the right, with step height matching rank. From fourth place down it is a plain list ordered by score, with the bar length equal to the score itself. Tap any row to see which items that person reported (number, title, severity).

Scores come from the number of reports and their severity: P1 counts 5, P2 counts 3, P3 counts 1.5, P4 counts 0.5, questions and pending items count 1. After summing, **the highest is fixed at 100** and everyone else is scaled, to one decimal. The rule is printed at the bottom of the page so anyone can recompute it.

Items raised by the maintainer are not listed: this board is for the people who reported, not for the person who fixed.

---

## v3.82.0 · 2026-11-29 (Clear Water from a Living Source)

### Avatars: one account, one image everywhere

The avatar in world chat differed from the one on your profile for two reasons: each chat row carried a *message* id, which the avatar generator treated as a user id, so the same person got a new avatar with every message; and the work list and video page used only the author name with the default 2 levels, while the profile used the level you chose.

There is now a single algorithm: the avatar is derived from the account, and the colour level always comes from the owner's own setting. Profile, world chat, work list, video page and comments all show the same image.

### The assistant can search the web now

It used to only *read* pages — give it a URL and it reads the text, but give it a keyword and ask for something new and it could only say it cannot search.

Web search is now available: Chinese queries go through Tencent Yuanbao (with an AI summary and cited sources), English or structured lookups through AnySearch, and Shenma as the last fallback. Results can be paged (Yuanbao 1–6, Shenma 1–5); hits come with titles and links, and if nothing is found it says so, naming the engine and page it tried.

Searching counts against your AI quota, exactly like a normal question.

### Feedback can be typed and submitted with Enter

A report can carry a type (bug / suggestion / other) and an evidence link (page URL or screenshot link, up to 255 characters, http and https only).

Enter submits, Shift + Enter inserts a newline; the Enter used to pick a candidate in a Chinese IME is not treated as submit.

### Errors no longer show you code

A boot failure used to print the raw exception, file path and line number on the page; API failures could surface database errors verbatim. That is for the maintainer, not for visitors.

The page now shows one plain sentence, a retry button and a reference code (like E261129-a1b2c3). Give the code to the maintainer and the cause can be found; the original text only goes to the log.

### Session tracking pages instead of piling up

It used to auto-load as you scrolled, so a long list kept growing and reaching an earlier session meant a lot of scrolling. It is now 20 per page with previous / next and a clear page counter.

### Also

- The same IP now yields the same fingerprint across visit records, login throttling, audit and bans, so rows can be matched across tables.
- Background tasks (storage cleanup, link re-check, score recalculation, file integrity) leave a log entry when they fail instead of stopping silently.

---

### Most of what this version fixes, you found first

Leaf🍃 reported devices that had signed out still showing as online, a component used by QR sign-in failing to load on some networks, and was the first to notice that avatars in world chat did not match the profile.

小李v reported that registration could be probed to learn which email addresses were already taken, and pointed out that the assistant, asked to "search this for me", would only say it cannot reach the internet — this version wires up web search.

9876, Goose and lty each described a piece of the same symptom; together they made it clear why human verification kept popping up repeatedly on one page.

FPrsaeer-goto1891 reported the page freezing after verification passed, and noted that the notice at the time was too technical to act on.

Fiona reported that ranking order did not match the scores, which ended up as "every board states its sort key at the top".

Thank you. The more specific the report, the faster the fix — every change in this version maps back to one of the items above.

---

## v3.81.0 · 2026-11-28 (A Rotten Axe Handle)

### A second path through verification

When the main channel gives no answer for 20 seconds — a slow network, an extension blocking the widget, or the widget simply failing to load — the dialog switches in place to a 10×10 Gomoku puzzle: four stones are already in a row on the board, and filling the single correct cell completes five.

Each board is generated fresh: the other stones are placed at random, yet only one cell on the whole board is correct. A wrong pick brings up a new board. Only a correct answer lets you continue signing in, registering or submitting.

Whether the board appears is not up to your browser: the site reaches the verification channel from its own server and only serves a puzzle when that channel is genuinely unreachable. Otherwise blocking it locally with a proxy or an extension would be a way to skip verification altogether.

Turnstile remains the default channel; the board only appears when the widget genuinely cannot be used, and nothing is relaxed because of it.

---

## v3.80.0 · 2026-11-28 (A Fine Saddle for a Good Horse)

### Festival themes reworked

All 49 festival themes have been redesigned. Each has its own background, accent and text colours — one set for light mode and one for dark, so dark mode no longer ends up with pale text on a pale background.

Icons follow the season too: the trophy, star, paper plane, leaderboard, calendar and magnifier keep their familiar shapes but pick up a festival accent — lanterns and paper-cuts for Spring Festival, a full moon and osmanthus petals for Mid-Autumn, slanting rain and willow leaves for Qingming, ripples and red cord for Dragon Boat.

Decoration stays at the edges of the viewport (top, bottom or sides), never covers content and never blocks a tap; when the system asks for reduced motion, the decoration animation stops.

### Fixed

- **Photos wrongly rejected on upload**: photos and screenshots from Xiaomi (HyperOS) were rejected as "carrying extra data" because markers written into their metadata were mistaken for scripts. Metadata is now stripped before the check, while files that really contain code are still refused. The message is also actionable now.
- **CAPTCHA looping or hanging**: when a page had more than one verification mount point they overwrote each other, and a failed attempt reused the old credential — so the widget kept reappearing. If the network or browser blocked the widget there was no way out. Each mount now has its own widget, a failure always fetches a fresh credential, and after 20 seconds you get a "tap to retry" link.
- **Signed-out devices still shown as online**: online status is now judged by the latest heartbeat; devices idle for long are taken offline and no longer listed, with "online" and "recently active" shown separately.
- **Personal AI chat knew fewer tools than the lobby AI**: it was told about 8 tools while 6 more (site overview, category stats, announcement, exact calculation, random picks, lunar calendar) were allowed but unmentioned. Both entries now build their list from one registry, so what they say matches what they can do.
- **Email hints during sign-up could reveal whether an address is registered**: all branches now return "code is wrong or expired", with the same status code and response time.
- **"Higher score but lower in the list"**: every board now states what it is sorted by, and while a scoring update is still being recalculated the board says the order may temporarily shift.
- **Long fields squeezed to one character per line in the panel, long titles breaking cards**: panel tables scroll horizontally on narrow screens and board titles clamp to two lines.

### Other

- Festival themes are in place earlier on first paint, with no extra stylesheet to wait for.
- Removed a batch of old appearance resources that are no longer used.

---

---

## v3.78.0 · 2026-11-27 (A New Face)

### Changed: avatars are 5×5 patterns

Avatars used to be 4×4 blocks; they are now GitHub-style 5×5 mirrored patterns derived from your name together with your UID. Existing accounts are recalculated automatically — nothing to upload.

Two accounts with the same name do not get the same avatar: the UID takes part. If a collision is ever detected, the registration time and UID8 are added in turn, so avatars stay unique site-wide. An administrator rename also changes the avatar.

### Added: choose the avatar's colour levels

Settings → Appearance now has "Avatar colour levels": 1 to 4, deciding how many colours the pattern uses. Other people see the levels you set, not their own.

## v3.76.0 · 2026-11-26 (Seen)

### Added: an in-site scanner

Scanning to sign in used to mean leaving the browser for the system camera app, then coming back.

"Mine" now has **Scan** at the top: it opens the rear camera, you put the code shown on the other device inside the frame, and the confirmation page opens as soon as it reads it — confirm there and that device is signed in. If the camera is unavailable (page not https, an older WebView, permission denied) you can pick a screenshot from photos, or paste the link / code.

Only this site's sign-in codes are accepted: a 16-digit (or 32-digit) id is extracted and nothing else is followed, so a scanned code can never redirect you anywhere. Scanning some other QR code says so plainly instead of acting on it.

The decoder loads on demand — nothing extra is downloaded until you tap Scan.

## v3.75.0 · 2026-11-26 (Pointing the Way)

### Added: a direct route to QR sign-in from "Mine"

Guests on the "Mine" page only had a "Sign in / Register" button; QR sign-in sat in the fourth tab of the sign-in page with nothing on the site pointing to it, which in practice meant it could not be found.

"Mine" now has a "Sign in with QR code · scan with a signed-in phone" button that goes straight to that tab. The sign-in page also accepts a direct link (`#/login?tab=qr`); previously only the email-code tab could be reached that way.

### Changed: the four sign-in tabs wrap on narrow screens

On a phone the four tabs were squeezed into one row with tiny text, easy to overlook. Narrow screens now show them in two rows.

### Added: a line of guidance under the device list

To sign a new device in: open this site there → sign-in page → "Sign in with QR code", then scan it with this phone. That sentence is now printed right under the device list.

## v3.74.0 · 2026-11-25 (Words and Deeds)

### Fixed: the documents described the wrong human check

Human verification now uses Cloudflare Turnstile only. The Terms, Privacy Policy, Features page and their English counterparts still said that a Cap channel took over when the primary was unavailable, and Cap was still listed among third-party services. Those sentences and that table row are gone — the documents now match what the site actually does.

Nothing in the product changed; only the documentation is now accurate.

## v3.73.0 · 2026-11-22 (Sharp Tools)

### Updated: the Android deploy tool now covers every setting

The companion deploy tool (APK) can now configure everything the source has: site timezone and forced HTTPS, administrator username, AI limits and models, site-wide rate limits, security and sign-in, the circuit breaker, suspicious links, rule sources, liquid glass, content moderation, the origin shield, human verification (including its rate limit), OpenRouter, Turnstile and the diagnostic passphrase. They all live under "Advanced", collapsed by default.

One rule: **leave it blank and the source default applies**. The tool never pre-fills, generates or hard-codes a key, and the produced config no longer contains placeholders such as `CHANGE_ME_DEBUG_KEY`, `YOUR_OPENROUTER_API_KEY` or `your-domain.example` — an empty diagnostic passphrase stays empty (which means those pages are unreachable), and the shield's host falls back to the domain you entered or stays empty (shield inactive). Key fields are masked.

### Fixed: the database name was overwritten by the site name

The old build replaced the site name on the first `name` it found — and the first `name` in the config belongs to the database block. The database name ended up being the site name, so the deployed site could not connect to its own database. Site names now go into the `site` section only.

## v3.72.1 · 2026-11-22 (Numbered)

### Fixed: numbering in document lists

Numbered lists in Features (sections 3 and 7) and Terms (section 5) had duplicates and gaps — two items numbered 4 in one section, or a jump from 11 straight to 13. They now run in order, and the English page is corrected the same way. Not a word of the content changed; only the numbers.

## v3.72.0 · 2026-11-22 (Night Watch)

### Changed: protection now judges by origin and behaviour, not just volume

There used to be a single view: site-wide requests per minute. That view has two flaws — a slow script can stay under the threshold forever, while a normal peak (several dozen visitors at once) could be mistaken for an attack and freeze the whole site, needing a manual restore.

Counters are now kept per dimension, and **only the small set that actually misbehaves is handled — never the whole site**:

- one origin sending far too much (over 600 requests a minute) → that origin alone is refused for ten minutes;
- one origin failing sign-in repeatedly (30 times in ten minutes) → its sign-in is refused for half an hour;
- **one device trying 8 or more different accounts within ten minutes** → that device's sign-in is refused for an hour. This is the credential-stuffing case: traffic that rotates IPs but keeps the device never trips an IP-only threshold, because each address only tries a few times;
- a non-administrator hammering the admin entry (20 times in ten minutes) → that origin alone is refused for an hour;
- site-wide sign-in failures spiking (300 in ten minutes with a failure rate above 80%) → recorded as a "sign-in under pressure" signal.

Site-wide freezing stays, but no longer on volume alone: it triggers at twice the threshold, or at the threshold when one of the signals above is present. A plain peak no longer stops the site.

### Added: a separate gate for bulk registration

One origin registering more than 8 accounts in ten minutes is refused and stays refused for half an hour; abnormal site-wide registration volume is recorded as a signal too. The 11·14 incident began with registration flooding.

### Added: @-mentioning members in the world chat

Type @ in the message box (or tap the @ button beside it) and a candidate list appears. It lists only **members who really exist and are not suspended**, matched by the first characters of the name; tapping inserts the mention, ↑↓ to move, Enter to confirm.

Inside a message, only a username that really exists is marked as a mention — anything typed after a bare @ stays ordinary text and is not treated as calling someone.

Lookups are prefix-only and return a few results at a time; there is no "list every member" entry, so the member table cannot be pulled out through this feature.

Ordinary visitors never touch these thresholds: a page view is a dozen requests, a day holds one or two sign-ins, and one device is one account.

---

## v3.71.0 · 2026-11-22 (Each to Its Own)

### Added: sign-in with a QR code

The sign-in page has a "Sign in with QR code" tab: the computer shows a code, you scan it with a phone that is already signed in and confirm there, and the computer is signed in — no password typed on the desktop.

- The code is **valid for two minutes and works once**; it dies the moment it is confirmed, and an expired or used code tells you to refresh.
- **A human check comes first, before the code is generated** — the same gate as password sign-in — and **the confirming phone passes one too**, because that tap hands a sign-in to another device.
- The endpoint is built for the assumption that it will be hammered: at most 8 codes per hour per origin and 400 per hour site-wide, a hard cap on how many pending codes can exist at once (beyond it, new requests are refused rather than queued into the database), a poll limit per code, expired and spent codes deleted immediately, and a polling secret issued once with only its hash stored — a wrong secret still counts as an attempt.

### Fixed: an account could keep only one custom theme

"Save to mine" used to overwrite: saving a second theme deleted the first, including ones collected from the theme directory. Themes now coexist, **up to 10 per account**, listed under "Me → Appearance → My themes" with one-tap switching and deletion. Saving the same theme again updates it instead of piling up copies, and the retention period went from 7 days to 90.

### Changed: custom themes always render in Liquid Glass

A custom theme brings its own background, icons, borders and click effects, while a "design style" (Liquid Glass / MD3 / Pixel / Sketch / Neo-brutal) still sits underneath. The two used to stack, so the same theme looked very different from one style to another, and some combinations fought each other.

Applying a custom theme now switches to Liquid Glass automatically; the previous style is remembered and restored when the theme is removed. Want another style? Then not using a custom theme is the answer.

---

## v3.70.1 · 2026-11-21 (The Name Matches the Thing)

### Fixed: devices that were signed in but never appeared

The previous version only recorded a device at the moment you signed in. Two kinds of devices therefore never showed up: those already signed in before that version (they had not signed in again since), and those whose browser never delivered a device identifier (some in-app WebViews, private browsing, or a gateway stripping custom headers).

It now works on the principle "signed in counts as one device": any request carrying a valid sign-in credential adds that device to the list within ten minutes, with no need to sign in again. When no identifier arrives, a soft identifier derived from the browser details and network prefix is used instead — less precise, but the device no longer disappears entirely.

Two related fixes: an administrator's activity was not being recorded (so the "no operations at all" check was always true for them), and the request that opens the "Mine" page now registers the current device first, so you see yourself as soon as the page loads.

---

## v3.70.0 · 2026-11-21 (Each in Its Place)

### Added: signed-in device management

The "Mine" page now shows where the account is signed in. An account keeps at most **3 devices** online at once.

- **Device list**: a device-type icon on the left (computer / phone / tablet / TV / car head unit / inside the Kimi app), the browser name in the middle, brand and engine underneath (for example Samsung · Blink), plus a browser fingerprint when one has been reported. Chinese browsers keep their own names (Huawei, Xiaomi, vivo, OPPO, Quark, UC, QQ) instead of all reporting as Chrome.
- **One-tap sign-out**: any device can be signed out from the right-hand side and its credential stops working at once.
- **Remote account switch**: the "Switch" button on the same row changes the account on that device. Enter the target account and its password; once the password checks out on our side, that device reloads under the new account on its next request. The person using it does not have to do anything, and your other devices stay signed in. Accounts with email two-step verification and suspended accounts cannot be switched remotely.
- **Switch on this device**: "Switch account on this device" at the bottom of the list signs out this browser and returns it to the sign-in page.
- **Three-device limit**: when a fourth device signs in, the one idle longest is signed out automatically and you are told which one. Being pushed out also takes effect immediately.

### Added: yellow / orange / red marks for questionable devices

Three independent conditions; one marks the device "Check" (yellow), two "Suspicious" (orange), all three "High risk" (red). Hovering the mark explains why:

- the same device has been seen on **3 or more different IP ranges** — a wide spread, as if it moved or came through a proxy;
- more than **10 minutes after signing in there is still no browser-side trace** — page scripts never ran;
- more than **24 hours after signing in there has been no activity at all**.

These marks are advisory and never ban an account by themselves: changing networks, using a private window, or leaving a tab idle can each trip one of them, so acting on it is still a human decision.

---

## v3.69.2 · 2026-11-21 (Ramparts)

### Changed: hardening pushed as far as "block every data centre" allows

We looked for a Cloudflare toggle that permanently blocks all hosting-provider traffic. **There is none.** The three things reachable on the free plan were checked: the managed free ruleset's 42 rules are all exploit signatures (Log4j, Shellshock, plugin CVEs) and know nothing about where traffic comes from; Browser Integrity Check only catches sloppy headless clients; Bot Fight Mode challenges rather than blocks, and residential proxies walk through. Custom rules have no "this IP belongs to a hosting provider" field either.

So it comes down to lists. Two things were done:

- **The two probing providers are blocked at the network level**: AS216014 (BestDC) 193.47.62.0/24, and AS218785 (TC DATACENTER) 45.138.12.0/24 plus 185.218.86.0/24 — whole prefixes, so changing address does not help.
- **The ASN list grew from 41 to 69**, each new entry checked against its AS registration (Selectel, Clouvider, Timeweb, Pfcloud, GTHost, Hostwinds, Aeza, InterServer, Hostinger, Leaseweb, Psychz, FranTech, M247, netcup, Scaleway, UpCloud, Zenlayer and others). One was removed: AS45517 in the old list is a Sri Lankan carrier, not a data centre — completeness is not worth blocking real users.

### Changed: "Remember" gains the second probe and the limits of that list

Appendix 8 now carries two new sections: O.8 on the 21 Nov round (403 up to 694, the first 331 responses of 429, 508 rising to 103, and 199 requests probing `/api/admin`), and O.9 explaining why no one-click switch exists and exactly how far a list can go.

---

## v3.69.1 · 2026-11-21 (Consolidated)

### Changed: the 11·14 report in "Remember" has been reorganised

Fifteen appendices (A through L, plus the three added later for machine load, the second attack and the third) were tiring to navigate. They are now grouped into eight by theme:

| New | Content |
|---|---|
| 1 | Actor and toolchain |
| 2 | Statistics and baseline |
| 3 | Request anatomy |
| 4 | Interaction record and legal analysis |
| 5 | Cost, benefit and one-page conclusion |
| 6 | Method and its limits |
| 7 | Timeline and capability grading |
| 8 | Machine load and the two events after |

**Nothing was deleted** — only re-layered and merged by topic. A mapping table from old letters to new numbers sits under the contents list, so anyone quoting an old number can still find the passage.

### Added: the second probe of the third event (21 Nov)

After the first probe (18/19 Nov), a second run of the same shape appeared on 21 Nov. Two things changed:

- **It hit the rate limit for the first time**: 331 responses of 429, where the previous round had none. The pacing is denser, not the same slow script replayed.
- **It started probing the admin endpoint**: 199 requests to `/api/admin`, absent from the previous round's top-ten paths. That endpoint needs a session, so nothing can be read — but it tests whether the admin entry is exposed separately.

Seven-day total: 8,650 requests, still nothing that crushes a shared host (the first event was 5.58 million). The verdict is unchanged: a portent, not a full third attack.

---

## v3.69.0 · 2026-11-21 (On to the Sea, Never Turning Back)

> From Li Bai's *Bring in the Wine*: "Do you not see the waters of the Yellow River come down from heaven, rushing to the sea, never to return?" The river only goes forward. After several attacks the site keeps shipping — this release is the proof.

### New: International Data Transfer Notice

The Site's data lives outside mainland China: the server is hosted abroad, pages pass through overseas edge nodes, and moderation calls overseas services. Under Articles 38 and 39 of the PRC Personal Information Protection Law, such transfers require separate notice and **separate** consent — they cannot be folded into the general consent in the Terms of Service.

So it is now a document of its own: what data travels, to which recipients, on what legal basis, what rights you have, and how to withdraw.

The English version is **not a translation**. For readers in Europe, the UK and the US it is written against the EU GDPR (including Chapter V), the UK GDPR, California's CCPA/CPRA and the other state privacy statutes, Canada's PIPEDA, Australia's APP 8 and Singapore's PDPA — the rules that actually apply where you are, rather than Chinese statutes rendered into English.

### Changed: a separate tick at sign-in

There used to be one box: "I agree to the Terms of Service and the Privacy Policy". International transfer now has its own line and its own tick, required before you can sign in or register. Without it you can still browse public pages, the leaderboard and the documentation.

The tick is timestamped and stored with your account as evidence of consent.

### Fixed: the admin panel occasionally reported "HTTP 508"

Opening the panel fired several module requests at once; the host caps how many requests it will handle simultaneously, and the surplus received its error page instead of data. Requests are now queued — surplus ones wait their turn — and transient errors of that shape are retried automatically instead of being shown to you.

---

## v3.67.0 · 2026-11-17 (Moved to the Tall Tree)

> From the *Book of Songs*: "out of the dark valley, up to the tall tree" — change where you live, the tree stays the same tree.

### Changed: new domain

The site now lives at **kimi-game-rank.de5.net**, with a new hosting account. Neither of the previous accounts can be restored, the mirror site is retired, and from now on there is one site only.

### New: an appendix on the second attack

Volume N is appended to the 11·14 report and runs to a single paragraph: the second attack came after the accounts had been permanently suspended; the site served nothing but the suspension page and no code was changed, yet requests kept arriving, and the quota refilled within minutes of each restoration. The raw material could not be assembled (force majeure), so the volume carries no figures and draws no inferences.

One thing can be stated without data: a site that is not open does not generate requests by itself.

### Changed: the origin-protection target domain

Origin protection now matches the new domain; the old domain entry is replaced.

---

## v3.66.0 · 2026-11-17 (Drawn Apart)

> Two accounts on one page make a false ledger. This release does one thing: draws the unrelated part off the timeline.

### Fixed: the 11·14 timeline no longer contains 11·3

The original report ran 2–6 November together with 11·14 into a single "13 days 4 hours" narrative. The two events are unrelated, so they are now separated:

- The overview table keeps only the 11·14 nodes; all seven 11·3 lines are removed
- The minute-by-minute timeline drops the 11·3 phases and leaves one line in their place pointing to the 11·3 file
- The working-hours distribution and the span table are recalculated for the remaining range: 07 Nov → 15 Nov, 7 days 21 hours (previously "13 days 4 hours")
- "Is there a temporal continuation?" changed from yes to no — consistent with the conclusion that the two events are unrelated
- The comparison section against 11·3 stays: it exists to explain why these are not the same event, and it is not a timeline

---

## v3.65.0 · 2026-11-17 (Entered)

> *Entered* is a bookkeeping word: an entry only counts once it is written down in the ledger. This release adds no features; it writes down what the machines actually went through during the 11·14 round.

### New: the 11·14 file gains a "machine load" appendix

A new appendix (M) at the end of the report, dealing in numbers rather than judgements:

- Host panel, that day: 5.58 million requests, 3.6 GB transferred, peak entry-process failures 6,800 (main site) and 8,547 (mirror)
- Site-side sampling: in the same half hour the request count was about 1,186× the previous day's, the slowest single request took 28.85 s, and memory peaked at the 128 MB ceiling
- Three readings: memory hit a hard ceiling rather than creeping up; there were zero 5xx responses throughout (the site did not crash, it was slowed); entry-process failures and request latency are two ends of the same thing
- Four boundaries: the panel's "daily total" and "curve peak" cannot be added together; site-side figures are a 30% sample; the panel's CPU value is a counter, not a percentage; the raw access log is held by the host

Every existing volume is untouched; the appendix stands on its own.

---

## v3.64.0 · 2026-11-16 (Sweat-Blue)

> Bamboo slips were roasted over a fire until they sweated out their moisture, so they would not be eaten by insects — that step was called *sha qing*, and so the annals themselves came to be called *han qing*, "sweat-blue". Here it means: the record is copied verbatim, not a word changed.

### New: the 11·14 file is now the full report

The 11·14 entry under *Remembering* now carries the **original text** of the full investigation report — some forty-nine thousand characters, not a word altered. Seventeen volumes plus appendices: the registration flood inside twenty-six minutes, the 180 accounts' source distribution and work rhythm, the technical proof of the three gaps, the six-dimension comparison against 11·3, the capability grading and the one-page conclusion.

- Folded by volume — open the one you want instead of scrolling the whole thing
- Independent of the 11·3 entry: not merged, not a sequel, and the report itself spells out the evidence for "unrelated"
- The same original text is in the open-source repository, so it can be checked line by line

### Fixed: long sections were cut off when opened

Previously, a section taller than a fixed limit was clipped at the bottom once expanded — three sections of the 11·14 report exceeded it. Sections now open to their real height, however long.

### Fixed: wide tables pushed the page sideways on phones

The report contains many tables. On narrow screens they used to widen the whole page. Each wide table now scrolls on its own and the page itself stays put.

---

## v3.63.0 · 2026-11-16 (Double Gates)

> From the *Book of Changes*: "Double gates and night watches, to meet the violent guest" — set more than one gate, and keep watch through the night.

### New: origin protection

The site now accepts **only requests that passed through Cloudflare**. Connecting directly to the origin address leads to a "page not found" screen and reveals nothing about where the site actually lives.

- Normal access through the site's domain: **exactly as before** — no extra check, no slowdown
- This can be switched off in the configuration; once off, direct connections work again immediately
- The mirror site does not enable it

### Fixed: who decides the human check

Previously, the order of verification channels could be influenced by a request parameter — effectively handing the choice of "which check to use" to the visitor. It is now decided **entirely by the site**.

- For ordinary users: **no perceptible change**
- For scripts: the trick of "pick the easiest channel yourself" no longer works

### New: a global ceiling on registration

The per-source limit stays as before, and a site-wide hourly ceiling is added on top.

Normal daily registration is in the single digits to a few dozen — far below the ceiling, so real people will not meet it.

### New: source address check

When registering or signing in, the source address must be an identifiable public address. Forged addresses, private-network addresses, and documentation-reserved addresses are rejected and recorded.

### New: "A Record of What Happened"

A record of the two incidents, 11·3 and 11·14 — when, how large, by what mechanism — plus what we changed afterwards and the one thing we have not solved. The two are unrelated and are written separately.

It is in the "More" menu.

---

## v3.62.0 · 2026-11-15 (Let the Wind Blow)

### New: access check

The site has been under a sustained flood of requests, so an access check is now in place:

- **Individual origins with a record of high-frequency bursts must pass one human check before browsing**; once passed, everything works normally for 2 hours without asking again
- The check is provided by Cloudflare Turnstile; if it cannot load, the page falls back to two backup channels, and if none work it shows a hint and a retry button
- Only origins that sent a large burst of requests in a very short window are asked; ordinary visitors rarely see it
- A verified origin gets exactly the same features as usual

### Load reductions shipped in the same batch

Not new features — without them the site could not stay up:

- Automatic refresh for comments and new messages now **backs off step by step**: with nothing new, the interval stretches from 45 seconds to 3 minutes; it stops entirely while the page is in the background and refreshes once immediately when you return
- The control panel now refreshes every 60 seconds instead of 30
- Document pages are cached per version, so the same version is not downloaded twice

### New: static mode under extreme traffic

When the site receives an extreme burst of traffic it switches to a static page and every API pauses. **A freeze does not lift itself** — only the site owner can restore it, so even someone holding in-site admin rights cannot open that door. See section 14 of the feature guide.

### Fix: the location cache used to keep the raw IP

The location cache stored the third party's raw response in full, including the IP address that was being looked up. It now keeps only country, province, city, the location string and the carrier, and existing records were cleaned up. This brings the site in line with the privacy policy promise: only irreversible fingerprints, never plain IP addresses.

### Note

This is an emergency measure, not a permanent one. It will be turned off once the flood stops, or once requests can be stopped before they reach the host.

### Known limitation

This check cannot stop the kind of attack that exhausts the host's daily quota — by then the request has already arrived and the cost is already paid. The real fix is to keep requests from reaching the host at all.

---

## v3.61.8 · 2026-11-13 (Spread the Word)

### New: contest landing page

- A standalone page at `/themes.html` explains in one place how to take part, how far a theme can go, and the conditions for all three honour tiers plus the review criteria
- Three entry points on the page — submit, main site, mirror — one tap each on mobile, plus "copy the submission link"
- The gallery now links to it from its top-right corner, so it is reachable without leaving the site
- The same page is published to GitHub Pages as well; both copies stay identical and it works offline

## v3.61.7 · 2026-11-13 (Gathering of Talent)

### New: contest honours

- Three badges shown next to an author's name, styled like the administrator mark:
  - **First to Jump In** — the very first person on the site to submit a theme (administrators and sub-administrators excluded), awarded once and kept forever
  - **Small Steps, Solid Gains** — two themes approved
  - **Craftsmanship** — three themes approved, at least one of them featured
- Visible in comments, the world chat, the rankings, work pages and the gallery; the second and third tiers are recalculated from currently approved themes, so they step back down if a theme is removed or withdrawn
- A one-off note about the contest appears on entry and spells out all three tiers; the same device will not see it again for 14 days
- The gallery marks itself "Open for entries" next to the title, and the submission area shows which badges you already hold

## v3.61.6 · 2026-11-12 (A Road to Follow)

### Fixes

- Tapping "Theme gallery" in the menu opened the "Me" page instead: the new page was never registered in the address allow-list, so its address was treated as unknown and fell back to the default page. It now opens properly, submission form included
- The address changed from /theme to /themes to match the naming of every other page; the old address redirects, so links already shared keep working

## v3.61.5 · 2026-11-12 (A Hundred Schools)

### New: theme gallery

- A standalone "Theme gallery" page in the menu: submit the theme you made, and everyone can use it once approved
- Each account starts with 1 submission slot; administrators can raise it to 2 or 3 per user
- Slots count pending and approved themes; rejections do not count and withdrawing frees the slot
- Submit by picking a file or pasting JSON, up to 1 MB; dangerous constructs are rejected outright
- The gallery lists every approved theme with the total count, searchable by name, author or id
- Two actions per card: **Save as mine** (adds it to your themes, switchable in Appearance) and **Apply** (this device only)
- Administrators can mark a theme as featured: pinned and highlighted in the gallery
- "Design spec" at the top right jumps to the full specification in the repository

### Control panel

- New "Theme submissions" section: pending / approved / rejected / all, with search
- Approve, reject (with a reason), delete, feature or unfeature
- Adjust a user's submission slots (1 to 3)

## v3.61.4 · 2026-11-12 (Fully Wired)

### Themes

- The 53 icon positions that previously existed in name only are now wired to real interface elements: action buttons, input toolbars, video controls, status messages, avatars and identity, appearance and language settings — writing them into a theme now takes effect
- Every action button carries an icon, including like, reply, delete, copy link, share, retry, load more and expand replies
- The detail page gained "Copy link" and "Share" buttons, backed by `action.copy` and `action.share`
- The drawer menu gained "World chat" and "Mine" entries
- Video messages show a pause mark when paused and a mute badge when muted
- An offline banner appears at the top of the page when the connection drops
- All empty states now carry an icon that themes can replace
- The light/dark toggle icon follows the current mode: sun for light, moon for dark, half-circle for system
- The theme specification gained a lookup table listing where each of the 75 positions appears

### Fixes

- Corrected a wrong icon position name in the specification (one place said `nav.rank`; the real name is `nav.total`)

## v3.61.3 · 2026-11-11 (True to Its Name)

### Docs

- The theme specification and the theme directory guide were rewritten from scratch, reorganised as fields → capabilities → safety → validation → submission, with duplicated and contradictory wording removed
- Fixed a wrong icon position name in the examples: one place said `nav.rank`, the real name is `nav.total`
- Added a "wired up / not yet wired" list so it is clear which icon positions take effect today and which do not yet
- Added documentation self-check: every complete example in the docs is run through the validator, and every position name must match the implementation

## v3.61.2 · 2026-11-11 (Right Where It Belongs)

### Fixed

- Cloud sync always failed when importing a theme: administrator and sub-administrator accounts can now sync too, not just regular users
- An imported theme now appears in the design-style list alongside the built-in ones; tap it to switch, and tapping a built-in style automatically switches the imported one off

### Improved

- When sync fails, the reason is shown instead of a bare "failed"

## v3.61.1 · 2026-11-11 (Everything In Its Place)

### Added

- Themes can define the icons of the three bottom tabs (rankings / chat / mine), the menu button and the light-dark toggle
- Themes can define a dialog's background, text, border and backdrop, with an optional separate set for dark mode that switches automatically
- The number of stylable element positions grew from 12 to 22, covering the top bar, segmented control, switch, toast, drawer, tool card and empty state

### Fixed

- With dark mode combined with a seasonal skin, some cards stayed white and text contrast was poor

## v3.61.0 · 2026-11-10 (The Finishing Touch)

### Added

- Themes can define an effect for taps anywhere on the page: shape, colour, spread and animation all come from the theme, and it appears right where you tap
- Themes can define the border, radius and shadow of 12 element positions: cards, buttons, inputs, the tab bar and more
- Section 22 of the theme specification documents both features: how to write them, which properties are allowed, what is not

### Security

- A theme can only supply styles, never selectors, and cannot change positioning or hit-testing: no layer can cover a button or swallow your taps

## v3.60.9 · 2026-11-09 (Every Hue Its Own)

### Added

- Appearance settings can now import a theme file: pick a `.json` or paste the text, and it applies immediately without a reload
- A theme can define its name (Chinese / English / Japanese), accent colour with a one-line description, corner radius, layered backgrounds (image, SVG or pure CSS, each positioned, faded and slowly animated), per-position icon replacements, a font, and forced light or dark mode
- Signed-in users get their theme synced to the cloud: still there on another device within 7 days, gone automatically after that
- The official theme library ships 49 seasonal themes with the source; to submit your own, the repository has a dedicated issue template

### Fixed

- A theme can only change how the site looks, never what it can do: SVGs containing scripts, plain-http images, and styles or variables outside the whitelist are all rejected

## v3.60.8 · 2026-11-09 (Proof of Identity)

### Fixed

- Visit statistics now accept only data sent by pages on this site: page views forged by external scripts are no longer counted, so the numbers on the panel are real again
- Alerts now separate "third-party service failure" from "a problem on this site": email delivery, QR login and video parsing failures are no longer recorded as internal errors

### Improved

- Monitoring data is now reported once every 30 seconds (immediately once 40 events have queued), reducing the number of requests and easing the load on the server

## v3.60.7 · 2026-11-08 (Closed Gate)

### Changed

- Accounts suspended by a public notice are now stopped right at the sign-in step: changing networks or IP addresses no longer helps, and signing up a new account from the same browser is refused as well
- Other people on the same network are unaffected and can still register and sign in normally

### Notes

- Only the sign-in and sign-up doors changed; nothing else on the site behaves differently.

## v3.60.6 · 2026-11-08 (Lost and Found)

### Fixed

- Signing out no longer results in an "expired session": the site switches back to a usable guest identity right away, and signing in again no longer needs a page refresh
- The discussion area under the incident archive (11·3 attack) accepts comments again; posting used to fail with "work does not exist"
- After leaving a page idle in the background, your session recovers by itself instead of asking you to refresh

### Notes

- Bug fixes only; no new features.

---

## v3.60.5 · 2026-11-06 (Dead End)

### Fixed

- Unknown addresses now show the 404 page immediately instead of leaving the request waiting; directory-style addresses ending in `/` are treated as "page not found" as well and no longer reveal whether a directory exists
- The 404 page is rebuilt in the site's visual language, with direct links back to the home page and the rankings
- Monitoring data is now written in batches, which visibly reduces database load for the same amount of data
- Control panel key verification no longer lapses while you are still working in it: it stays valid as long as you keep using the panel, and only asks again after 2 hours of inactivity or 12 hours since the last verification — saying which of the two it is

### Notes

- No public URL segment has changed; every existing link keeps working

---

## v3.60.4 · 2026-11-06 (Full Disclosure)

### Updated

- The 11·3 entry under "History" is now the full technical report: request-level evidence, every attacker action mapped to its record, a comparison of the two sites' versions, the relevant legal provisions and sentencing ranges, and queries anyone can re-run
- The source code is already published under AGPL-3.0, so these technical details add no new exposure

---

## v3.60.3 · 2026-11-06 (Iron-Clad Record)

### Updated

- The 11·3 entry under "History" is now a full report: what the three attacks were, a timeline accurate to the second, what the attacker did, what was lost, and how such conduct is classified under criminal law
- Corrected figures: 194 registered users, 193 accounts deleted, around 400 works removed

---

## v3.60.2 · 2026-11-06 (Follow the Thread)

### Fixed

- The History detail page failed to load: the discussion area was missing its container, so rendering stopped at the comments step
- The discussion count and the thread of an entry now display correctly

---

## v3.60.1 · 2026-11-06 (Set It Right)

### Fixed

- The History list and detail pages failed to open, reporting a parameter error
- The world chat address moved from `/chat` to `/world`; the old address was blocked by the host firewall and returned 403

---

## v3.60.0 · 2026-11-06 (On the Record)

### Added

- A "History" page: every attack this site has suffered is recorded here. Each entry has a name, a start and end time, a perpetrator status, and the full written account
- The account is split into collapsible sections; only the summary is expanded by default
- Each entry has its own discussion thread, sharing the same comment system as the violation notices

### Note

- The "perpetrator" field states only confirmed facts; anything unresolved is recorded as "unconfirmed", never as a guess

---

## v3.59.0 · 2026-11-06 (Mend the Fold)

### Security

- Unbinding an email now requires the current password; previously any signed-in session could do it
- Unbinding an email no longer silently disables two-factor sign-in as a side effect
- Control-panel authorisation is now bound to the session environment: changing network or browser requires the admin key again
- Links inside comments, chat and work descriptions are limited to in-site paths, http(s) and mailto; anything else is rendered as plain text
- Site sync accepts ordinary user data only: roles and password material are never overwritten across sites, and the admin row is never replaced
- Requesting a verification code before signing up no longer reveals whether an email address is already in use

### Fixed

- Key actions (sign-in, announcement edits, work and account deletion, email bind/unbind, entering the control panel) are now recorded and traceable
- Runtime logging creates its own directory when missing instead of failing silently; files rotate above 4 MB
- Backend credentials no longer keep a plaintext copy; existing ones are cleared during upgrade

### Note

Almost everything in this release comes from reviewing one incident. Some of it is invisible to users, but it decides whether the next one can be investigated at all.

---

## v3.58.0 · 2026-11-04 (Light on Its Feet)

### Improvements

1. **Work pages no longer poll comments on a fixed beat**: previously the page asked "any new comments?" on a timer whether or not you were watching. The hosting this site runs on caps how many requests may run at the same moment; background polling like that eats into the allowance when traffic picks up, and the symptom is an occasional whole-site failure. It is now on demand — leave the page and it stops; after several checks in a row with nothing new it slows down step by step (45s → 90s → 180s); a new comment brings it straight back; long stretches without any activity slow it down too. New comments still appear on their own.

2. **Dashboard refresh went from 30 to 60 seconds**: dashboard figures are not second-sensitive, so this simply halves the requests.

3. **Public docs are cached per version**: unchanged version, straight from local cache — no redownload every time you open a page.

4. **Crawl rule fixed**: a rule used to exclude the whole path segment that public docs live under, which effectively kept those docs out of search results. It is narrowed now, so the docs can be crawled, while maintenance scripts — which have no reason to be indexed — stay excluded.

### Changes

5. The "Making" credit on the About page now lists deepseek-v4-flash and MiniMax-M3.1-Flash.

6. The v3.56.3 entry below embeds its video, so it can be watched right there.

## v3.57.0 · 2026-11-02 (New Way Round)

### Fixed
1. **Verification mails stopped arriving**: linking an address, code sign-in and two-factor sign-in all depend on mail getting there. The first few went out, then deliveries kept failing and nothing was retried — the anonymous delivery channel has a quota of its own, and once that quota was used up every attempt failed. Now a failed delivery is retried automatically and tried across the delivery channels in turn; when the anonymous channel is out of quota, a different sending account is picked up automatically, so nobody has to click twice.
2. **Categories were never actually decided by the model**: the "re-categorise" area in the control panel still ran an old keyword rule set, which did not match how the site actually decides, and the model's own answers were never written back. The preview and the run now both use the model, falling back to keyword rules only when the model is unavailable; every entry is marked with its source, and works the model is unsure about keep their current category.

### Added
3. **Two new control-panel areas**: "Mail channels" shows each channel's current state, the reason the last attempt failed and the sending account in use, and can send a test mail to any address you type in; "Category judgement" shows whether the model is available, how many works sit in each of the four categories, and where each work's category came from (model / rule fallback / from the API / not judged).

## v3.56.4 · 2026-11-02 (Clouds Part)

### Fixed
1. **Submitting a work always failed**: clicking "Submit a work" returned nothing but "服务器内部错误" (internal server error) — for everyone, with any work. A new work has to be categorised before it is stored, and that step read its cache with an incomplete set of arguments. The resulting error had no fallback, so a single internal failure aborted the whole submission and all the user saw was that one line. This is fixed, and every step of the submission path now has a fallback: if the review service itself errors the submission proceeds and the error is logged, reading the work fails with a readable message, and a storage error is no longer swallowed whole — the cause is written to the log so the next occurrence can be traced to a specific step.

## v3.56.3 · 2026-10-31 (Right Remedy)

### Fixes
1. **The personal assistant always failed with "AI HTTP 429"**: the shared lobby AI stayed healthy because it always uses the free model; the personal assistant fell back to the *thinking* model when a model was unavailable, and the thinking model — like every other paid tier on this site — currently has **no quota**, so upstream answered 429 with "insufficient balance or no resource pack". Whatever model you picked, the fallback landed on that same dead model. A model fallback is now in place: when the primary (or thinking) model has no quota, the request retries once on the free model with thinking switched off. Streaming only falls back before any text has been emitted, so the answer never repeats. The error message now says what actually happened.

The story behind this release, in video form:

BV1cTx46CEhX

## v3.56.2 · 2026-10-31 (Set Right)

### Fixes
1. **"Unlink" did nothing**: the button rendered, but its click handler had been attached to a different dialog, so pressing it neither reported an error nor unlinked anything. The handler now sits where it belongs, and the unlink request uses the same submission style as the other write actions.

## v3.56.1 · 2026-10-31 (Gaps Filled)

### Fixes
1. **"Please sign in" while already signed in**: the email-linking endpoint only admitted "user" and "sub-admin" roles, so an administrator — who is a perfectly signed-in account — was turned away by a role check and shown "please sign in" when requesting a code. Everyone except guests can use it now.
2. **Email can be unlinked**: a linked account gets an "Unlink" button in the same dialog — one click, no code needed. Unlinking also turns two-factor off, since without an address there is no second factor to receive.
3. **Two-factor now covers administrators**: administrator passwords are verified on a separate path that skipped two-factor entirely. If the account row has a linked address and the switch is on, an administrator must pass the email code too.

## v3.56.0 · 2026-10-31 (Prepared for the Worst)

### Account
1. **Link an email while registering**: the sign-up form has an optional email field — fill it, request a code, type the code; leave it empty and registration works exactly as before, just without the email-based ways in.
2. **Two-factor sign-in**: a switch in "Mine" turns it on. Once on, signing in takes one more step — after the password, type the code sent to your email. It requires a linked address first, and flipping the switch asks for your current password.
3. **Code sign-in and two-factor do not stack**: the "email plus code" path already uses two factors, so it will not ask for another code.

## v3.55.0 · 2026-10-31 (Worthy of the Name)

### Account
1. **Email can now be linked**: in "Me", click "Bind email" — enter the address on top, request a code and type it below. The code is valid for two minutes; once it checks out the address is linked, and changing it uses the same dialog.
2. **One address belongs to one account**: an address already linked to another account is refused outright; each account holds exactly one address, so linking again simply replaces it.
3. **Sign in with any of three forms**: UID, username, or email — all with the password.
4. **Sign in with an email code**: the sign-in page has a new "Code sign-in" tab. Enter the address, request a code, sign in — no password to remember. If nothing arrives, check the spam folder first; accounts without a linked address can link one in "Me" and use this path right away.

### Categories
5. **Categories are now decided by content**: most feeds carry no category at all, so nearly everything used to land in "Games". Works are now sorted into Games / Tools / Literature / Derivative by **title and description**, and existing works are being re-classified in batches.

### Fixes
6. **Document URLs no longer 404**: paths such as `/docs/scoring` were being caught by a server rule meant for private directories and rendered "Page not found". They open normally now, and uppercase spellings are accepted too.

## v3.54.0 · 2026-10-29 (Ever Renewed)

### Festivals
1. **Long March Victory Day (22 October) added**: on this day in 1936 the Second and First Front Armies met at Jiangtaibao and the Long March ended. The name **counts the years automatically** — 2026 shows "90 Years Since the Long March", phrased naturally in Chinese, English and Japanese rather than by dropping a number into a template.
2. **A matching theme**: the snow mountains are outlines only with a pale snow line along the ridge, and a diagonal band widening from the bottom of the page runs into the distance for the column heading north. A single dark red note appears once; there is no festive colour, and drifting snow is the only motion.

### Five easter eggs
3. **Opening the developer tools** points out that the site is AGPL-3.0 and gives the repository. It only mentions it — nothing is blocked and nothing fights back.
4. **A console note**: version, licence and repository.
5. **Arrow-key password**: ↑↑↓↓←→←→BA scatters a burst of stars.
6. **Tap the site name seven times**: tells you the version and leaves a note from development.
7. **Visiting between midnight and 5 a.m.**: one line suggesting you get some sleep, once a day.

Each egg fires once per device and stays out of the way; on mobile the tap-based ones work without a keyboard.

## v3.53.0 · 2026-10-29 (In Due Season)

### Fix
1. **Lunar festivals no longer leak across years**: deciding "is today a lunar festival" used to compare only month and day, so last year's date for the same lunar day could be taken for today when the month and day happened to match. The clearest case was Chongyang: in 2025 it fell on 29 October, which made the Chongyang theme appear again on 29 October 2026 — while this year's Chongyang was actually 18 October. The check now compares the full date, and the year-crossing cases in the 12th and 1st lunar months still resolve correctly.

### New
2. **A note on the day itself**: opening the site on a festival day now says which festival it is and which theme is active, with a way into the full write-up; it appears once per day only.
3. **"About today"**: a new entry at the top of the drawer (only shown when a festival falls today) with the festival's **overview, origins, customs and story**. If two festivals share the day, both are shown in turn.
4. **All three languages**: each of the 48 festival themes has a document in Chinese, English and Japanese, section for section.

## v3.52.0 · 2026-10-28 (Measure Twice)

### Human verification
1. **Voting now requires verification**: tapping the vote button on a work opens a verification dialog; once it passes, the vote is submitted automatically — no second confirmation needed. Close the dialog or fail the check and nothing is voted.
2. **Submitting feedback requires it too**: the same dialog appears before a feedback post goes out.
3. **Undoing a vote does not**: removing a vote only subtracts, so it cannot be used to inflate anything and stays one tap.
4. **Sites without verification are unaffected**: voting and feedback remain single-tap.

### Vote count
5. **The work page shows the count**: the number of votes sits next to the button and updates immediately whether you vote or undo, with no refresh needed.

## v3.51.0 · 2026-10-28 (Shore Up the Foundations)

### Uploads
1. **Three gates on image uploads**: a pixel limit (12000 per side, 40 million in total) rejects images that are a few KB on disk but decode into hundreds of MB; content scanning rejects any file carrying script markers (the classic `GIF89a` header with PHP code after it); JPEG / PNG / WebP are re-encoded once, stripping metadata such as where the photo was taken along with any appended data. GIFs keep their animation and rely on scanning plus a non-executable directory.
2. **The upload directory cannot execute scripts**: code placed there will never run.

### Bounds
3. **Request bodies are capped at 1 MB with a nesting depth of 32**: a request carrying tens of MB is refused outright instead of exhausting memory first.
4. **Numeric inputs are clamped**: paging, offsets and batch sizes stay in sensible ranges, and batch operations have an item cap — one request cannot delete the whole site.

### Authorisation and null safety (reviewed)
5. **Every write endpoint was reviewed one by one**: each delete or edit checks "owner or administrator", administration actions require a second factor at the panel entrance, and form writes carry an anti-CSRF token. This round added the confirmation that personal settings cannot take someone else's identity, plus null-safety fallbacks on the front end — an endpoint returning an unexpected shape no longer blanks the page.

### Front-end tamper protection
6. **The entry script carries a content check (sha256)**: if the file is rewritten, the browser refuses to run it rather than running modified code.
7. **An integrity manifest for key files (sha256 + md5, signed)**: twenty files covering the entry, front-end output and security core are compared every 10 minutes; the control panel gains a "File integrity" block that can verify on demand and list any differing file. Changing a file without the manifest, or changing the manifest without the key, is detected either way.
8. **A runtime guard in the page**: it only counts two things — a key node of this page being removed, and a built-in browser API being replaced. Nodes added by browser extensions (image downloaders, translators, style managers) never count and are never touched, so normal extensions keep working. Findings are recorded only; nothing is blocked.

## v3.50.0 · 2026-10-28 (Names That Mean Something)

### Readable addresses
1. **Every path segment now says what it is**: the ranking is `/rankings`, a work is `/works/12`, yours is `/me`, the control panel is `/admin`, a ban notice is `/banned/12`, a violation notice is `/notices/12`, World Chat is `/chat`, submitting a work is `/submit`.
2. **Documents use short English names**: `/docs/features`, `/docs/ai`, `/docs/community`, `/docs/scoring`, `/docs/admission`, `/docs/terms`, `/docs/privacy`, `/docs/changelog`. The Chinese name (e.g. `/docs/入榜规则`) still works and redirects to the matching address.
3. **Search always uses `?q=`**: `/rankings?q=keyword`. Every search entry point takes that one parameter, so a copied link reproduces the same results.
4. **The short addresses from the previous release all redirect**: `/rank`, `/detail/12`, `/doc/…`, `/mine`, `/panel`, `/violation/12` and `/discipline/12` still open — they simply jump to the new spelling.

## v3.49.0 · 2026-10-28 (Back to Basics)

### Addresses
1. **Page addresses are plain paths now**: the ranking is `/rank`, a work is `/detail/12`, a document is `/doc/…`, with no `?p=rank&arg=12` query-style addresses and no `#` needed. Cleaner to paste to someone and cleaner for search engines.
2. **API addresses lose the `.php`**: endpoints are now `/api/works`, `/api/lobby` and so on. The old addresses ending in `.php` still work, so external scripts and caches are unaffected.
3. **Old links keep working**: opening a legacy address (`?p=detail&arg=12`, `#/detail/12`) jumps to the matching new one, and in-site links — including those inside documents — now navigate in place instead of reloading the whole page.
4. **Sub-directory deployments work too**: when the site lives in a sub-directory, styles, scripts and API paths pick up the prefix automatically.

## v3.48.2 · 2026-10-26 (Worthy of the Name)

### Documents
1. **The Privacy Policy now lists every cookie and browser storage item**: the interface language (`kimgr_lang`), the automatic-theme switch (`kimgr_skin_optout`), the session language-alignment marker, the "deep thinking" switch in World Chat, the QR sign-in device identifier, the location cache (`kimgr_geo`) and the read-notice marker — nine items in all. The page promised "all of them — there are no hidden entries" while the list was incomplete; it now matches reality.
2. **The location wording is more precise**: our server does not store coordinates in plain text; they are cached in your own browser for 24 hours for reuse.
3. **The English changelog catches up**: v3.46.0 through v3.48.1 — seven releases — are now recorded, matching the Chinese page version for version.

## v3.48.1 · 2026-10-26 (In Name and in Fact)

### Two refinements to human verification
1. **No more "primary channel unavailable" notes while everything is working**: the page no longer shows a message suggesting the widget is broken when it is in fact rendering fine. Channels are switched only on real failure: once the primary has rendered, nothing touches it, even if a one-off probe comes back empty.
2. **The fallback's self-check now waits 5 seconds instead of 3**, and it no longer reports failure once a result has already been obtained — a slow network will not get a component swapped out mid-initialisation.
3. **The reason for switching channels goes to the browser console only** (press F12 and look for `[captcha] switched to …`), not onto the page.

## v3.48.0 · 2026-10-26 (Impregnable)

### Human verification now uses Cloudflare Turnstile
1. **Sign-in and registration are verified by Cloudflare Turnstile**: usually one click, and in most cases no interaction at all — no more watching a progress bar while a puzzle is computed.
2. **Every result is checked server-side before you are let in**, and the server confirms the result was issued for this site's domain — a result obtained elsewhere cannot be reused here.
3. **A failed check is a refusal**: the door is never opened merely because the verification service itself is down.
4. **Results are valid for 5 minutes and can be used once**: after a failed submission you are asked to verify again rather than reusing an old result.
5. **The third-party entries in the Privacy Policy and the Terms of Service are updated**: the provider is now Cloudflare Turnstile, stating that it receives your access IP and browser environment signals, and noting that the check does not use cookies for cross-site tracking.

## v3.47.0 · 2026-10-24 (Four Seasons, Eight Nodes)

Limited-time festival themes grow from 11 to **48 skins** — **37 new ones**, each designed on its own with its own palette and its own translations, none built from a shared template.

### Fixed solar dates (24 new)
1. **New Year's Day** (1/1): the first light of the year — a thin line along the horizon, a few tick marks, one faint band of dawn light leaking from behind it.
2. **Chinese People's Police Day** (1/10): an eight-pointed badge and warning tape — deep navy with silver-grey, the outline of an eight-pointed badge top right, two diagonal strips of tape on the left.
3. **Valentine's Day** (2/14): a single-line rose — white ground, one rose drawn with a single unbroken line, petals unfilled.
4. **April Fools' Day** (4/1): an upside-down question mark — one inverted question mark and a dashed line. The least serious set on the site, and its colours are remarkably plain.
5. **Qingming** (4/5): slanting rain and a weeping willow — grey-green ground, a willow top right, fine rain drifting down at an angle.
6. **Earth Day** (4/22): the rim of a sphere — a sphere drawn as its outline only, one cloud band crossing it, between blue and green.
7. **World Book Day** (4/23): a cone of lamplight — warm light falling as a triangle, a single sheet of paper inside it.
8. **International Workers' Day** (5/1): a wrench and a hammer — deep ochre ground, the two crossed, industrial, no ornamental pattern.
9. **Youth Day** (5/4): a paper plane climbing — one plane angling upward with a long trail behind it.
10. **World Smile Day** (5/8): one arc and two dots — an arc and two dots, and nothing else at all.
11. **International Museum Day** (5/18): case glare and a clay jar — the diagonal reflection on a glass display case, a plain clay jar inside.
12. **International Children's Day** (6/1): three blocks and a paper plane — three coloured blocks stacked unevenly, a paper plane top right.
13. **World Environment Day** (6/5): the veins of one leaf — a whole leaf's veins drawn in fine lines, green kept restrained.
14. **International Olympic Day** (6/23): five thin rings — five rings outlined and unfilled, interlocking.
15. **International Day Against Drug Abuse** (6/26): a broken chain — deep blue and silver; three intact links, then a fourth slipped out of line.
16. **CPC Founding Day** (7/1): a single five-pointed star — vermilion and muted gold; the most formal set here: no gradient, no texture, just two colours and clean geometry.
17. **July 7 Incident** (7/7): a crenellated wall with a gap — a length of battlement along the bottom, a breach in the middle, a dark red note inside the gap.
18. **PLA Day** (8/1): army-green cloth — the page carries a very fine warp-and-weft grid, a red star top right. Unlike the flat sets, this one has the texture of fabric.
19. **Surrender of Japan** (8/15): a flag at half-mast — plain white, one pole, the flag stopped at mid-pole and hanging without wind, outlined only.
20. **Chinese Doctors' Day** (8/19): one heartbeat trace — a line running flat from the left, then one deep trough and one sharp peak, teal with mint.
21. **Victory of the War of Resistance** (9/3): a horizon and a sliver of dawn — a horizon line with a half-arc of warm light rising behind it. No fireworks, no cheering.
22. **Teachers' Day** (9/10): a stick of chalk and three specks — blackboard green, a chalk stick lying at an angle, three specks of chalk dust beside it.
23. **September 18 Incident** (9/18): a torn calendar cell — a calendar cell top right, with a crack splitting the middle one from top to bottom.
24. **Martyrs' Day** (9/30): a memorial wall and one small star — rows of fine vertical lines along the bottom like a row of name plates, one very small star top right, unlit. The darkest and quietest set on the site.

### Lunar dates (11 new)
25. **Laba Festival** (8th day of the 12th lunar month): seven grains and a bowl of porridge — a rough clay bowl, seven grains suspended above the rim, a wisp of faint steam.
26. **Weiya** (16th day of the 12th lunar month): the banquet winding down — one low-hanging lamp, a corner of tablecloth, a pair of chopsticks set down.
27. **Northern Xiaonian** (23rd day of the 12th lunar month): candy melon and paper-cut lattice — an octagonal paper-cut window with a piece of candy melon beside it.
28. **Southern Xiaonian** (24th day of the 12th lunar month): dusting and a bamboo broom — a bamboo broom leaning at an angle, four specks of dust drifting up.
29. **Chinese New Year's Eve** (last day of the 12th lunar month): seeing the year out to the final tick — a watch face with the hands at the end, a 福 character beside it.
30. **Lantern Festival** (15th day of the 1st lunar month): lanterns and tangyuan — a bowl of tangyuan, three hanging lanterns of different sizes above.
31. **Shangsi Festival** (3rd day of the 3rd lunar month): cups on a winding stream — a small cup floating on the water, three ripples spreading outward.
32. **Dragon Boat Festival** (5th day of the 5th lunar month): one angular zongzi and water ripples — a sharply angular zongzi tied with string, three ripples below.
33. **Qixi Festival** (7th day of the 7th lunar month): a river of stars and one star on each bank — a diagonal band of stars across the top, a bright starred point on each side.
34. **Zhongyuan Festival** (15th day of the 7th lunar month): one river lantern — a lamp on the water, a soft halo beneath it, three ripples. The only set here with no outlines and no shadows: everything is done with glow.
35. **Mid-Autumn Festival** (15th day of the 8th lunar month): a full moon and a thin cloud — a full moon with a halo, one thin cloud crossing its face.

### By weekday (2 new)
36. **Mother's Day** (2nd Sunday of May): a three-petal carnation — one three-petal carnation with a fine stem, soft pink on off-white.
37. **Father's Day** (3rd Sunday of June): the shoulders of an old coat — the shoulder line of a worn coat, brown tones, no ornament at all.

### Calendar rules
1. All four window types are evaluated in Beijing time: fixed solar dates, lunar dates, the Nth Sunday or Thursday of a month, and multi-day windows.
2. **Lunar dates across the solar new year**: dates in the 12th and 1st lunar months can fall in January or February of the following solar year. Laba, Xiaonian and the New Year's Eve previously went missing in some years and now match correctly.
3. When two sets fall on the same day, a fixed order decides: in some years 8/19 is both Chinese Doctors' Day and Qixi.
4. Switching the skin away manually inside the window stops the automatic theme, as with the existing festivals.

### Translations
Names and descriptions for all 37 sets exist in Chinese, English and Japanese. Titles use established public wording with no evaluative language (for example Surrender of Japan / 日本の降伏; the July 7 and September 18 incidents are given with both the internationally used and the local name — 七・七事変（盧溝橋事件）, 九・一八事変（満州事変）).

## v3.46.3 · 2026-10-24

### Six new limited-time themes
1. **1024 Programmer's Day** (10/24): binary green — dark green ground with terminal green, three columns of faint 0s and 1s drifting down, a breathing cursor top left, a `</>` top right, a very light scanline layer over the page; all digits in monospace.
2. **May 12 Commemoration** (5/12): slate blue-grey — one candle, two white chrysanthemums, a layer of mist. A thin line along the bottom runs from the left and stops at the middle of the screen, quietly noting that this day is also half of 1024.
3. **Spring Festival** (nine days from the 1st day of the 1st lunar month; solar dates computed each year): vermilion and gilded — two lanterns swaying gently, an octagonal window flower, four flakes of gold drifting down.
4. **Journalists' Day** (11/8): lead type and red ink — paper white with lead black, three faint newspaper column rules on each side, a hand-drawn red circle top right (the circle never closes), a pen nib bottom right, a double rule under the masthead; headings switch to a serif face.
5. **Winter Clothing Festival** (1st day of the 10th lunar month; solar date computed each year): frost and a folded garment — a cold moon, six very slow frost grains, the silhouette of a folded winter coat bottom right. This is a day of remembrance: no warm colour anywhere, no festive motion.
6. **Thanksgiving** (4th Thursday of November; the date changes each year): pumpkin and maple leaves — cream paper with pumpkin orange, a pumpkin bottom right, two maple leaves spinning down, a pool of warm light along the bottom.

All six themes switch names and descriptions with the interface language; the English and Japanese wording follows local reading habits. Switching the skin away manually inside the window stops the automatic theme, as with the existing festivals.

## v3.46.2 · 2026-10-23

### Fixes
1. **Submit a Work: a successful QR scan now fills the login in automatically.** Previously you scanned the code and confirmed on the phone, but the box stayed empty with only "scan to authorise" showing — Kimi returns the status name with a prefix this site did not recognise. All four states (waiting for scan / scanned, awaiting confirmation / success / expired) are now recognised, and a success fills the login straight in.
2. **The work search has a Search button**: type a keyword and either press the button or hit Enter; search-as-you-type still works.
3. **The AI chat page no longer raises a "page script error"**: opening the AI chat and loading model information could break the page and stop the answer. Fixed.
4. **The same class of hazard was swept site-wide**: every variable that could clash with the translation mechanism has been renamed, so the same error cannot reappear on another branch.

### Re-check
Rankings, World Chat, Mine, About, Submit, Feedback and the document pages were all walked through in the Chinese, English and Japanese interfaces with no script errors.

## v3.46.1 · 2026-10-23

### Fixes
1. **"Sign in by QR" on the Submit page works again**: it used to fail with a service-unavailable message. The site now requests the code on your behalf first, and the browser asks Kimi directly if the site cannot; only when both fail are you told to paste instead.
2. **"Show all" in a work's comments no longer errors**: comments with many replies now expand and collapse cleanly.
3. **The QR code carries a device identifier**, matching Kimi's own scan links, so phones recognise it more reliably.

### Translation completion
1. **The hero headline and the page title follow the language**: English and Japanese interfaces no longer flash a Chinese headline first, and the browser tab follows too.
2. **The whole About page is translated**: introduction, promo video, references, plans, acknowledgements, support and the moderator list.
3. **Additional coverage**: the sign-in and registration forms, the three steps of submitting a work, feedback, Mine (check-in, accent colour, blocklist rules, back-animation note), World Chat (emoji, images, video, @ the official AI, deep thinking), violation notices, the image viewer, comment actions, the announcement banner and top-bar tooltips.
4. **Late-loading content is translated too**: the moderator list, announcements and the human-verification widget used to arrive after translation had run; they are now covered.
5. **Document downloads use a localised file name**: English interfaces no longer show Chinese document names.

## v3.46.0 · 2026-10-22

### Languages
1. **The interface speaks Chinese, English and Japanese**: switch under Mine → Language. The first visit follows your browser's preferred language, and a manual choice is remembered. Ranking and category labels, buttons, forms, prompts and error messages, the design styles and accent colours in appearance settings, and the limited-time festival themes are all translated; **the control panel and the anomaly monitor are admin surfaces and stay in Chinese**.
2. **All eight documents have English editions**: features, AI guide, community rules, scoring, admission, terms, privacy policy and this changelog, section for section with the Chinese version.
3. **Documents follow the interface language**: a Chinese interface shows Chinese, English shows English, Japanese shows the English edition (no Japanese documents yet); the top of each document page states which edition you are reading.

### Fixes
1. **Image links in chat can no longer break the page**: an image address containing quotes and other special characters used to interrupt the chat page's script and leave the whole page unusable. Image addresses are now treated as plain text, and invalid addresses are rejected outright.
2. **Videos play inside the document page**: the Bilibili video in this changelog plays in-page instead of sending you elsewhere.
3. **Limited-time festival themes use neutral names in international interfaces**: English and Japanese wording follows local reading habits; Chinese names are unchanged.

### Note: image uploads may fail
The host is patching a PHP security issue, during which **any file-upload request may return 403**. Sending text, recalling and deleting, submitting works and QR sign-in, rankings and scoring are unaffected. Progress is tracked on the host's status page: https://status.infinityfree.com/issues/2026-10-21-403-errors/

## v3.45.1 · 2026-10-22

### Fixes
1. **An image link could break the chat page**: someone entered an image address containing quote characters, which interrupted the chat page's script and made the whole page unusable. Image addresses are now treated as plain text, and invalid addresses are rejected outright.
2. **Videos play inside the document page**: the Bilibili video in this changelog now plays in-page instead of sending you elsewhere.

## v3.45.0 · 2026-10-20

### Submit a Work
1. **Signed-in users can submit their own work**: fill in the name, work ID and cover; the system reads the work, scores it and lists it. **Two submissions per account per day.**
2. **Pick the work from community search**: the search box queries Kimi Community directly (the same search the control panel uses), and tapping a result fills in the work ID, name and cover. The work ID cannot be typed, so it cannot be mistyped.
3. **Login by QR code**: tap "Sign in by QR", scan with the Kimi App and the login is filled in; pasting also works. The login is used only for this one read and is not stored.
4. **Choose your own cover**: leave it empty to use the work's own cover, or fill in an image to use yours.

### Release video

BV1yjnm6bEoH

## v3.44.0 · 2026-10-17

### Scoring
1. **No more SSS inflation**: ratings are assigned by **rank** (only the top 2% are SSS, the top 10% SS, equal scores share a tier, and no tier exceeds its quota). Previously they were assigned by a score cut-off, so any cluster of equal scores flooded the SSS / SS tiers.
2. **Scores spread out — no more easy high scores**: free points that almost everyone collected are gone, and padding is worth less —
   - **Playability** weighs interaction more: having a work file counts 0.40 (was 0.60), interaction 0.40, instructions 0.20;
   - **Creativity** weighs variety of expression and novelty of form more (0.40 / 0.30); title distinctiveness and length fall to 0.30 combined;
   - **Effort** no longer equals volume: the investment baseline counts 0.35 (was 0.60), and "is it explained clearly" rises to 0.45;
   - **Full marks for text / code / files need more** (body text 800 → 1200 characters, lines 400 → 800, bytes 150KB → 300KB), so padding with words or code no longer reaches the top.
3. The aggregation **floor** drops from 0.20 to 0.10: the gap between strong and weak shows more clearly and low-scoring works are no longer lifted as a group.

### Deployment
1. **A new scoring system no longer recalculates automatically**: after deploying a new version the control panel shows "scoring system updated, site not yet recalculated", and "Start recalculation" runs it (in batches in the background, with progress). You can check the new rules first and decide when to run it.

## v3.43.0 · 2026-10-16

### Scoring
1. **New scoring algorithm, whole site recalculated automatically**: once the scoring system is updated, the site **recalculates every work's six dimensions and total with the new algorithm** after deployment — no manual step, and no more "new algorithm, old scores".
2. **Dimension names and descriptions updated**: the six dimensions are now **playability / creativity / depth / scale / effort / reputation** (grouped into work quality, author effort and community recognition). Old names (experience / cost / attitude / heat) have been replaced everywhere on work pages, in the control panel and in the documents.
3. **Progress is visible**: recalculation runs in the background and the "Update" area of the control panel shows progress; "Start update" speeds it up.

### Maintenance
4. The manual "Start update" now **recalculates the six dimensions with the current algorithm** by default (it used to refresh information only, which was easy to miss); bulk recalculation gets a higher outbound allowance so that works processed later are not scored low because their pages could not be read in full.
5. To keep scores you adjusted by hand, choose "update information only" in the "Update" area.

## v3.42.0 · 2026-10-15

### Site
1. **Optimised for search engines**: the site used to be a pure front-end app, so a search engine that runs no scripts saw nothing. The server now emits **a dedicated title and description**, a canonical link and **structured data** for every page, and **renders leaderboards and work content into the page** — it can be browsed without scripts, and the page contains real links for crawlers to follow.
2. **robots.txt and sitemap.xml added**: search engines can discover all work pages and document pages from them. The mirror domain is set to **noindex** site-wide, so only the primary domain is indexed and the two domains do not dilute each other.

## v3.41.0 · 2026-10-15

### Scoring
1. **Media count no longer counts**: the number of images, audio and video items **no longer affects any dimension** (it used to nudge playability and scale slightly). How many pictures a work has no longer moves its score — scoring looks only at **whether it runs, interaction, instructions, creativity, depth, investment and reputation**.

### Listing
2. **Listed works re-identify their links automatically**: after the detection logic was upgraded, listed works are **re-checked automatically** in the background, and any redirect page is replaced by the real work address (with the title corrected); the control panel can also trigger a re-check immediately.

## v3.40.0 · 2026-10-14

### Scoring system rebuild (more rigorous, dimensions related to each other)
1. **Three pillars**: the six dimensions form **work quality / author effort / community recognition**, and the total is aggregated from the pillars — **a weak pillar pulls the total down multiplicatively** (short-board effect) instead of each dimension standing alone.
2. **Weights with a basis**: pillar and dimension weights come from **AHP** (pairwise comparison matrices with a consistency ratio) and are then **corrected objectively from site-wide data** (CRITIC, weighting by dispersion and correlation) — no more weights picked by feel.
3. **More credible reputation**: the reputation dimension applies **Bayesian shrinkage** to engagement, pulling towards the site-wide mean when samples are few, so one like cannot make a legend.
4. **Dynamic ratings**: ratings follow **percentiles of the site-wide total** (top 2% / 10% / 25% / 50% / 75%) and float with the overall level.
5. Existing works change score under the new algorithm and are recalculated through "update / sync" after deployment.

---

> Earlier versions are recorded in the Chinese edition of this page and summarised in the repository's CHANGELOG:
> https://github.com/silverbullet-liang/kimi-game-rank
