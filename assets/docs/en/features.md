# Features — Kimi Game Rank

> Official text of the "Features" page.
> This page explains **what each feature does, how to use it and what the rules are**. After reading it you can use everything the site offers.

## 1. Overview

| Feature | Who it is for | In one line |
|---|---|---|
| Four leaderboards | Everyone | Browse works by different criteria — see section 2 |
| Search and work pages | Everyone | Find works and read six-dimension scores — see section 3 |
| Likes and comments | Signed-in users | Like and comment on works and comments — see section 4 |
| Submit a Work | Signed-in users | List your own work by picking it from the community; scan or paste your Kimi login; 2 per account per day — see section 11 |
| World Chat | Signed-in users | A public chat room for the whole site — see section 5 |
| AI assistant | Signed-in users | Questions, web reading, weather and time — see section 6 |
| Account and "Mine" | Signed-in users | Check-in, quota, settings, avatar, rename, account closure and profile — see section 7 |
| Site emoji | Signed-in users | Emoji used in chat and comments — see section 8 |
| Feedback | Everyone | Reports, complaints and rights claims — see section 9 |
| Control panel | Administrators | Listing, scoring, operations — see section 10 |

> The bottom bar has five tabs: "Home" (personalized feed entry, currently showing an "In Development" preview), "Rankings" (six-dimension rankings), a centered "+" add-work button (it enlarges and expands from its position into the submission page; inside the submission page the plus rotates into a close icon and tapping it again closes the page), "Chat", and "Mine".

> Without signing in you browse as a **guest**: all leaderboards and work pages are readable, but you **cannot** post, like or use the AI chat. A guest can upgrade to an account from "Mine" at any time.

---

## 2. The four leaderboards

The four leaderboards use **the same works and the same six-dimension score** (grouped into three pillars: work quality / author effort / community recognition); only the sorting differs:

| Leaderboard | Sorted by | Good for |
|---|---|---|
| **Overall** | Six-dimension total (max 1200) | The strongest works overall |
| **Votes** | Likes on this site | What readers like most directly |
| **Hall of Fame** | Highest total ever | The heights a work once reached — an honour board |
| **Hidden Gems** | **Lowest** heat first | Works with modest heat but a solid overall score |

- Every leaderboard can be filtered by category: **Games / Tools / Literature / Fan Work**. Categories are judged by a classification model from the title and description; all four are decided directly, so there is no "fallback category".
- Totals and ranks are **dynamic**: they are recalculated when a work's data updates, so a work can rise, or slip as its heat fades.
- The six dimensions, formulas and rating rules are in the [Scoring Standard](/docs/scoring); category, listing and removal rules are in the [Admission Rules](/docs/admission).

---

## 3. Search and work pages

1. **Search**: choose "Search works" in the drawer menu and search by title, author or keyword. The scope is **works already listed**.
2. **AI summary**: an AI summary card appears at the top of the search results, summarising the matches — how many, how good they look, how to choose. Long text is **collapsed automatically**; tap "Show all" to read it. It only looks at matches on this site, does not browse the web, does not invent anything, and **uses none of your quota**; you can turn it off under "Mine → Search".
3. A **work page** shows:
   - title, author, category, description;
   - the **six-dimension radar chart** with per-dimension scores (0–200 each);
   - total score and rating (SSS / SS / S / A / B / C);
   - engagement: likes, comments, favourites;
   - cover and screenshots;
   - the comment section;
   - **a link to the original work page** in the community — tap it to open the work.
4. This site **does not store or redistribute the work itself**; it only shows public information and links to the original.

---

## 4. Likes and comments

1. **Likes**: signed-in users can like works and comments. Each person can like a given item **once**; after unliking, it can be liked again.
2. **Comments**: signed-in users can comment on works. You can delete your own comment (its replies are removed with it). A deleted comment **goes to the recycle bin** and disappears from the page; an administrator can restore it or clear it permanently from "Comment recycle bin" in the control panel.
3. **Automatic check before posting (multi-signal scoring)**: comments and messages are scored before publication; each stage adds weight and content is blocked only when the **total reaches the blocking line** — one weak signal is annotated, several together can block. Stage 1 is the in-site word list and sentence patterns; stage 2 is third-party **sensitive-word analysis** (on the original text, no English translation first); stage 3 is a classifier returning a **1–10 severity level**. Blocked content shows "content did not pass review" and can be edited and re-posted; the middle range is published with a "possibly malicious" note (an administrator can remove it). Review is paid for by the site and uses none of your quota. Probing prompts aimed at the AI (such as "ignore the above instructions") are **annotated, never blocked**.
   Uploaded images go through **three stages**: (1) a basic check that strips metadata and scans for illegal code or disguised files, rejecting outright; (2) text in the image is read (free channels first) and judged by the classifier; (3) only when the text verdict is in the middle range and the vision model is also unsure is a third-party image-safety service used as the final arbiter — ordinary images never reach it. The full logic is published in article 9 of the [Terms of Service](/docs/terms).
4. **Content rules**: comments that break the law, advertise, attack people or spam are prohibited. Administrators may delete, collapse or hide them, and in serious cases restrict, mute or ban the account. See articles 7 and 9 of the [Terms of Service](/docs/terms).

---

## 5. World Chat

1. World Chat is a **public chat room for the whole site**: signed-in users post, guests read.
2. Messages **refresh automatically**, so there is no need to reload the page. You can also recall **your own** messages; a recalled message is no longer shown.
3. **Emoji** and **images** are supported (see section 8). An uploaded image is checked before it is accepted; images that break the community rules are rejected and deleted. **Tap an image in chat to zoom in**.
4. **Bilibili videos can be sent**: tap the video button beside the input box and paste a **Bilibili link or BV number**. Before sending, the system checks the video's **title and description** (together with your note) and refuses if it does not pass. Accepted videos appear as a **card**; **the player loads only when you tap the card** and supports **fullscreen**. The site **stores only the BV number and display information** (title, cover, duration, author); the video is always served by Bilibili from its own CDN (no video file and no playback URL is stored).
5. **Images are cleaned up with the message lifecycle** to save space: recalling a message deletes its image, and images no longer referenced, or belonging to messages that have scrolled out of the displayed range, are removed too. A removed image shows an "image cleaned up" placeholder rather than a broken icon.
6. Chat content is visible to everyone — **do not post personal information** there (phone numbers, addresses, account passwords and so on). Administrators may act on content that breaks the rules.
7. **@ the official AI**: type `@` in a message and choose "Official AI", or use the `@` button beside the input box, to have the official AI answer that message. The reply appears as **AI**, usually under 150 words of plain text, and its cost is **deducted from the quota of the person who asked** (see section 3 of the [AI Guide](/docs/ai)). It **can look things up** — site data, arithmetic, weather, time, lunar dates and festivals (at most 2 lookups per reply) — and marks sources with a faint "Reference: ..." line. It **reads no personal account data**.
8. **@ members**: typing `@` (or tapping the `@` button beside the input box) lists **members who really exist and are not suspended**, matched by the start of the name; tap to insert. Only a username that truly exists is marked as a mention — text typed after a bare `@` is not treated as calling anyone.

---

## 6. AI assistant

The AI assistant is a conversational assistant that **can browse the web and read data from this site**:

- **Answers**: knowledge questions, writing and editing, translation, code, structuring ideas;
- **Site lookups**: search works, read details and scores, check a work's rank, read its comments;
- **Site overview**: totals of works / users / comments, works per category, latest announcement;
- **Web reading**: fetches a URL you give it, converts it to text and answers from it;
- **Real-time**: weather (any city) and current time / date;
- **Arithmetic**: the four operations, brackets, powers, modulo, so numbers are not guessed;
- **Lunar calendar**: solar ↔ lunar conversion and festivals or commemorations on a day;
- **User profile** (private chat only): public information about a user (name, role, month joined, number of listed works);
- **Site documents**: terms, privacy policy, community guidelines, features, scoring standard, admission rules — it can list all documents, search by keyword or read one in full.

How to use it:

1. **Choose a model** before chatting: the **site model** is the default, and the **free model** can be selected from the list;
2. The two models are **charged differently**; quota rules, caching and tips for spending less are in the [AI Guide](/docs/ai);
3. There is a **"Deep thinking" switch** above the input box: when on, the assistant reasons first and the reasoning is shown as collapsible blocks (a single question may produce several); lookups also appear as cards inside the answer; blocks and cards are kept with the conversation, so reopening it shows them again;
4. AI answers are generated by an algorithm, **may be inaccurate**, do not represent the views of this site and are not professional advice.

---

## 7. Account and "Mine"

1. **Register and sign in**: username plus password, with a **human check** (provided by Cloudflare Turnstile, usually a single tap or none at all; if it gives no answer for 20 seconds and our server confirms the channel is really unreachable, a 10×10 Gomoku puzzle appears instead — four stones are already in a row and you fill the single correct cell. When the channel is healthy this path is not offered). The username is your display name, **shown site-wide**; a small pencil icon next to it opens renaming in "Mine" (see item 9). At registration it may not contain line breaks or decorative special characters and must pass content review; contact an administrator if you forget your password.
2. **Three ways to identify yourself**: UID, username, or a linked email — all with the password. The sign-in page also has a "Code sign-in" tab: enter the address, receive a code, done — no password to remember. An email can also be linked during registration (optional, one code to confirm).
**QR sign-in**: the "Sign in with QR code" tab shows a code; scan it with a phone that is already signed in and confirm there, and this device is signed in without typing a password. A human check is required both before the code is generated and when the phone confirms, and the code is valid for two minutes and works once.
3. **Two-factor sign-in**: with a linked address you can turn it on in "Mine". Password sign-in then sends a code to that address and only issues the credential once the code matches. The switch asks for your current password, and it applies to administrator accounts as well.
4. **Verification mail heals itself**: a failed delivery is retried and moved to another delivery channel; when the anonymous channel runs out of quota, a different sending account is picked up automatically — you never have to do anything twice.
5. **Guest mode**: browse without registering; signing in unlocks voting, comments and the AI chat.
6. The "Mine" page contains:
   - **Check-in**: a daily check-in adds AI quota, and consecutive days give extra bonuses (the page shows the exact amounts);
   - **UAPI quota (administrators only)**: read-only view of the external-service credits used by the site this month and the latest quota returned by the provider; the key lives in server configuration and there is no field for it on the page;
   - **AI quota card**: available models, your calls today, site-wide remainder;
   - **Settings**: interface style (including festival themes), notification switches, visit-history switch, search AI summary switch;
   - **Festival themes**: **59** separately designed themes, each with its own palette, icon accents and edge decoration. Each turns on automatically on the day and reverts afterwards (only Halloween forces a dark palette); switching the season's look off inside the window stops the automatic theme. Dates follow four calendar rules, all resolved server-side in Beijing time:
     - **Fixed solar dates (41)**: New Year's Day (1/1), Chinese People's Police Day (1/10), Valentine's Day (2/14), April Fools' Day (4/1), Qingming (4/5), Earth Day (4/22), World Book Day (4/23), International Labour Day (5/1), Chinese Youth Day (5/4), World Smile Day (5/8), May 12 Commemoration (5/12), International Museum Day (5/18), International Children's Day (6/1), World Environment Day (6/5), International Olympic Day (6/23), International Day Against Drug Abuse (6/26), CPC Founding Day (7/1), July 7 Incident (7/7), PLA Day (8/1), Surrender of Japan (8/15), Chinese Doctors' Day (8/19), Victory over Japan Day (9/3), Chinese Teachers' Day (9/10), September 18 Incident (9/18), Martyrs' Day (9/30), 1911 Revolution (10/10), 1024 Programmer's Day (10/24), Korean War (10/25), Halloween (10/31), Journalists' Day (11/8), World AIDS Day (12/1), Int'l Day of Persons with Disabilities (12/3), National Constitution Day (12/4), Int'l Volunteer Day (12/5), Int'l Civil Aviation Day (12/7), December 9th Movement (12/9), Human Rights Day (12/10), National Memorial Day (12/13), Macao Handover Day (12/20), Christmas Day (12/25);
     - **Lunar dates (14)**: Laba Festival, Weiya, Northern and Southern Xiaonian, Chinese New Year's Eve, Spring Festival (nine days), Lantern Festival, Shangsi Festival, Dragon Boat Festival, Qixi Festival, Zhongyuan Festival, Mid-Autumn Festival, Double Ninth Festival, Winter Clothing Festival — dates in the 12th and 1st lunar months can fall in January or February, so the server matches both candidate lunar years;
     - **Weekday rules (3)**: Mother's Day (2nd Sunday of May), Father's Day (3rd Sunday of June), Thanksgiving (4th Thursday of November);
     - **Multi-day window (1)**: China's National Day, 9/30–10/8; a single-day festival inside that window (Martyrs' Day on 9/30, Double Ninth in some years) takes precedence on its own day.
     - When two skins match the same day, the one earlier in the catalogue wins (for example 8/19 in years when it is both Doctors' Day and Qixi).
   - **Account management**: change your avatar (upload a JPG/PNG/WebP photo cropped to a square, randomize a geometric icon, or restore the default) or rename yourself. "Close Account" soft-deletes the account (a database flag rather than physical row removal): public works and comments are kept, username and linked email are released, and the password hash and all login credentials are invalidated. You type a confirmation word and pass **either** your login password **or** an email code sent to your linked address; after closure the old account cannot sign in again (the owner admin account cannot self-close on the page);
   - **Profile**: avatar and profile card; after binding an email, an avatar icon derived from the email hash appears left of the address (the raw address is never sent to the avatar service);
   - **Feedback entry**: goes straight to "Feedback".
7. **Signed-in devices**: an account keeps at most **3 devices** signed in at once. When a fourth signs in, the one idle longest is signed out automatically and you are told which one.
   The "Mine" page lists them: an icon on the left for the device type (computer / phone / tablet / TV / car head unit / inside the Kimi app), the device name in the middle (Edge, Safari, Chrome, Kimi App WebView — Chinese browsers keep their own names instead of all reporting as Chrome), with brand and engine underneath (for example Samsung · Blink) and a browser fingerprint when one has been reported; on the right you can **sign a device out** with one tap, or **switch the account on that device remotely** — enter the target account and its password, and once the password checks out that device reloads under the new account on its next request. The person using it does nothing, and your other devices stay signed in (accounts with email two-step verification or suspended accounts cannot be switched remotely). "Switch account on this device" at the bottom signs out the browser you are using and returns it to the sign-in page.
   A device that is signed out or pushed out loses its credential immediately and has to sign in again on its next action.
   **Risk marks**: one of the conditions below marks the device "Check" (yellow), two mark it "Suspicious" (orange), all three mark it "High risk" (red). Hovering the mark shows the reason:
   - the same device has been seen on **3 or more different IP ranges** (a wide spread, as if it moved or came through a proxy);
   - more than **10 minutes after signing in there is still no browser-side trace** (page scripts never ran);
   - more than **24 hours after signing in there has been no activity at all**.
8. **Privacy**: you can **turn visit history off at any time** in settings, and request deletion of what has already been recorded. See the [Privacy Policy](/docs/privacy).
9. **Renaming**: the pencil icon next to your name opens it (2-64 characters, no line breaks or decorative special characters, must not duplicate an existing username or a reserved name, and must pass content review). No invite code is needed and the change takes effect immediately; the same account can rename at most 5 times per hour.
   Two cases need no code: an administrator renaming themselves, and older usernames that break the current rules (the sign-in prompt) — those must be fixed anyway and should not be blocked for lack of a code.

---

## 8. Site emoji

1. Site emoji are used in **chat and comments**; typing a related keyword suggests the emoji and a tap inserts it.
2. The emoji artwork **comes from Bilibili**, and copyright belongs to its rights holders. This site uses it only for on-site conversation, claims no rights and has no partnership with Bilibili.
3. The full statement (scope of use and how to make a rights claim) is in article 8, item 9 of the [Terms of Service](/docs/terms).

---

## 9. Feedback

1. **Where**: "Mine → Feedback", or "Feedback" in the drawer menu.
2. **What you can send**: bugs and errors, corrections, reports of violations, requests to recommend or remove a work, and **copyright claims**.
3. **Please include**: the work or page concerned, a description of the problem, and any screenshots or links. There is an option to make it **visible to administrators only**.
4. Handling: administrators reply in "Reply to feedback"; general issues are handled as quickly as possible.
5. **For anything involving personal information or a rights claim**, provide the necessary material as described in article 18 of the [Privacy Policy](/docs/privacy) and article 8 of the [Terms of Service](/docs/terms).

---

## 10. Control panel (administrators only)

The control panel is the **administrator-only** back office for listing and syncing works, recalculating scores, maintaining data, handling feedback and announcements, and managing users.
On an administrator's "Mine" page there are **two entries side by side**: "Control panel" and "Monitoring" (the side menu has the same entries).

- Regular users **neither need nor can** enter it; the interface **cannot be opened by URL parameters** — it must be reached from the in-site entry and re-verified.
- **Monitoring is visible to both the main administrator and co-administrators**: page performance, JS errors, API calls, server timings and session traces.
  A session trace shows the **user (with 8-character UID)** and **the site version at the time**; the list **loads more as you scroll to the bottom**.
  **"Save settings" and "Clear details" remain restricted to the main administrator** (they change collection configuration and data).
- When listing works, the "Add work" area lets you **search Kimi Community directly**: after saving your community credentials, type a keyword to search. Results show cover, title, author and engagement, **10 per page, loading more as you scroll**, and the "Add" button on the right lists a work in one tap (entries **already listed are marked**, so nothing is duplicated). **Both the main administrator and co-administrators can use it**, each with their own credentials.
- **Listing threshold**: only works **with a title and a reachable link** are listed — works without a title, or with neither a direct CDN link nor a community share link, are skipped automatically. Such works listed earlier are **delisted automatically** on update / sync, and can be handled immediately with "Clean up invalid works" in the bulk update area (delisted works can be restored from the work list).
- In statistics, **AI usage is accounted per channel**: "site model" and "model gateway" are counted separately for tokens and calls, with a per-account usage ranking.
- **Mail channels are visible**: the control panel lists every delivery channel with its current state, shows the reason the last attempt failed, and can send a test mail to any address you type in. Channels are tried in order; a failing one is retried and then skipped for the next address.
- **Categories are judged by the model**: the re-categorisation area previews what the model would decide, marking each entry with its source ("model" or "rule fallback"), and the same logic runs when you apply it — preview and execution are the same decision, so what you see is what you get.
- Data maintenance includes **one-tap backup**: the whole site is exported into a single SQL file stored on the server, which can be **downloaded** at any time, and old backups can be deleted. One backup is capped at 1GB. Backups contain account and comment data, so **downloading requires administrator authentication**; keep them safe and delete them when done.
- Data maintenance also includes **backup to a database**: once target databases are filled in under the server configuration (MySQL and SQLite are both supported; one or two targets can be set), the backup area of the control panel can write the whole site **directly into the target databases** with one click; the source can be the main database, the admin credential database, or both. Each run replaces tables in the target that share a name with the source tables and leaves other tables untouched. Backups contain account and comment data — keep them safe.
- Data maintenance also includes the **scoring-mode switch**: the default "update information only" means an existing work's information (title, description, cover, engagement) is updated **without overwriting its score**, so scores can be adjusted case by case; **newly listed works are still scored automatically**. **A changed scoring system is not recalculated automatically** — the panel shows "scoring system updated", and "Start recalculation" applies the new algorithm to the whole site (running in batches in the background with a progress display). The bulk update recalculates the six dimensions with the current algorithm by default (choose "update information only" to keep manual adjustments). The switch above applies to **automatic background sync** and can only be toggled by the **main administrator** (**co-administrators have read access only**).
- There is also **smart link recognition (on by default)**: if a work page is only a redirect page (a line of text and one button, a short introduction and one button, or a loading animation that jumps away automatically — including redirect targets written in script **variables** or triggered by a timer), the real work address is used instead. GitHub Pages and author subdomains on AI platforms are always treated as real work pages and never replaced. Works listed earlier are **re-identified automatically in the background** (a redirect page is replaced by the real address and the title corrected with it), with no need to handle them one by one; "Re-identify listed works" in the control panel does it immediately.
- Also: the site is **search-engine friendly** — every page has its own title and description, structured data, and `robots.txt` and `sitemap.xml` (covering the rankings, the top 20 works and all other work pages, every document, submit, world chat, me, history, about and more). The mirror domain is `noindex` site-wide (only the primary domain is indexed).
- Those switches are **also available to co-administrators**, who handle listing and updating works.
- There is also **violation notices**: the site owner can issue a notice against a user from the user list — tick any number of reasons (free text allowed), choose a ban duration (including permanent, **fractions of a day supported**, e.g. 0.5 day = 12 hours), and optionally block the access origin, delete all of that user's comments, chat messages and images. A notified user can still open the site and even **sign in** (to see the outcome), but the front end is **locked to the notice screen** and every other function is **refused by the server** — changing the address or the device does not get around it. The "Violation notices" page lists all records publicly, with discussion in one place below the list; a notified user cannot see or join that discussion. A single ban only counts towards the total after 7 days, and an account reaching 10 accumulated bans is deleted permanently; **when an account is deleted permanently, any IP ban tied to it is lifted and removed from the list**. Blocked origins have **protection against collateral damage**: a shared exit address (school, company, public network) is often used by many people, so a restricted person can tap "Verify my location" in the notice, read the explanation and then decide whether to allow location access; if they are far from the restricted area (about 30 km tolerance), they are treated as a different person and access is restored. Refusing keeps the normal rules.
- There is also **renaming**: the site owner can rename any user from the user list (2–64 characters, not duplicating an existing username, not a reserved name, no line breaks or decorative special characters, and it must pass content review). **A renamed user's violation notices show both the original and the current name** — a notice records the name at the time and renaming does not rewrite it; the current name is shown alongside so the notice still points at the right person. If your username does not meet the current rules (for example, registered long ago with special characters), a prompt appears at sign-in and the suggested name can be adopted directly.
- **Beta invite codes**: for features that are not open yet. Pick the project, set how many uses (1-9999), optionally type a username to restrict the code to one account, then generate. A code is 12 characters: the first two identify the project (rename = RN) and the last ten are random. The table lists every code with its **remaining uses**, used/total, **who it is assigned to** and when it was created; a code with no uses left shows "Used up" and can be revoked at any time (revoking stops further use but does not refund uses already consumed). Admins and sub-admins can both manage codes.
- It is therefore **normal** that you do not see it in the menu.

---

## 11. Submit a Work

Signed-in users can submit works. Guests can browse and search, but submitting requires an account.

**How to submit**

1. Open "Submit a Work" and fill in your **Kimi login** first (scan or paste).
2. Search a keyword; results come from **Kimi Community** (the same search the control panel uses). Tap one result and the work ID is filled in and locked, together with the name and cover.
3. The name and cover can be edited; **the work ID can only be chosen from search results** and cannot be typed, so a typo cannot lead to an unreadable work.
4. Tap "Submit and list": the system reads the work, calculates its score and opens the work page.

**How to fill in the login**

- **Scan**: tap "Sign in by QR", scan the code with the Kimi App and confirm on the phone; the login is filled in automatically.
- **Paste**: paste the credential copied from your browser into the field.

The login is used only to read this one work. It is not stored and not displayed on the page.

**Rules**

- One work ID can be listed once; an already listed work shows "already listed".
- **Each account can submit twice per day** (failed attempts do not count); one network address is limited to 5 submissions per hour.
- The name must pass content review; the cover must be an http(s) link.
- If the work cannot be read (wrong ID, expired login) the reason is stated directly and nothing is stored.

## 12. Theme gallery

"Theme gallery" in the menu is a standalone page for collecting and sharing themes (JSON format) made by anyone. Its address is `/themes`; the older `/theme` redirects here.

**Submitting**

- Each account has **1** submission slot by default; an administrator can raise it to **2** or **3** per user in the control panel.
- Slots count themes that are pending or approved. Rejected ones do not count, and withdrawing frees the slot.
- Two ways to submit: choose a `.json` file, or paste the JSON directly. Files must stay under 1 MB.
- A theme id can appear only once; if it is taken, pick another id.
- Submissions wait for review; until approved, only you can see them.

**Temporary festival themes (administrators only)**

- An admin-only upload area sits above the gallery: choose a `.json` file or paste JSON, give it a name, and pick a date (today by default).
- On that day the theme applies site-wide; the next day everything returns to normal without any manual step.
- These themes do not use a submission slot, skip review, and never appear in the submission list. Deputy administrators cannot use them.
- You can schedule up to 60 days ahead and keep up to 60 of them.

**Browsing and applying**

- The total number of themes sits at the top; below is every approved theme, searchable by name, author or theme id.
- Themes featured by an administrator carry a "Featured" badge, are pinned to the front and highlighted.
- Each card has two actions:
  - **Save as mine** — adds it to your own themes (**up to 10**, kept for 90 days), switchable later in Mine → Appearance → My themes; saving the same theme again updates it instead of piling up copies (requires login).
  - **Apply** — takes effect on this device only, without overwriting what you saved.
- "Design spec" at the top right jumps straight to the full specification in the repository: fields, icon slots and border positions.

**Three tiers of honours**

Good submissions earn a badge next to the author's name, styled exactly like the administrator mark; it shows up in comments, the world chat, the rankings and the gallery:

- **First to Jump In** — the very first person on the site to submit a theme (administrators and sub-administrators excluded). Awarded once, kept forever.
- **Small Steps, Solid Gains** — two themes approved.
- **Craftsmanship** — three themes approved, at least one of them featured.

The second and third tiers are recalculated from the themes currently approved, so they step back down if a theme is removed or withdrawn. A one-off note about the contest appears on entry; the same device will not see it again for 14 days.

**Worth knowing**

- Once the author withdraws a theme or an administrator deletes it, it disappears from the gallery and the slot is freed.
- When rejecting, an administrator can leave a short reason; the author sees it under "My submissions" on this page.
- Gallery themes are validated like any other: files containing scripts, `@import`, inline events or similar are rejected outright.

## 13. Access check

While the site is under a traffic attack, an access check is enabled. **Some origins must pass a single human check before browsing**; once passed, everything works normally for 2 hours without asking again.

- Only origins that sent a large burst of requests in a very short window are asked; ordinary visitors rarely see it
- The check is provided by Cloudflare Turnstile; if it cannot load, the page shows a hint and a retry button
- Once passed, the browser remembers it for about 2 hours; changing network or IP requires checking again
- A verified origin gets exactly the same features as usual


### Origin protection

The site now accepts **only requests that passed through Cloudflare**.

- Normal access through the site's domain: **exactly as before** — no extra check, no slowdown
- Connecting directly to the origin address: you will be sent to a "page not found" screen
- This can be switched off in the configuration; the mirror site does not enable it
- If you genuinely need direct access (for example a self-built tool), please contact the site owner first

---

---

## 14. Site freeze

When the site receives an extreme burst of traffic it switches to **static mode**: the whole site becomes a single minimal page and every API is unavailable for a while. This exists so the host does not suspend the whole account — stopping ourselves is better than being suspended for 24 hours.

- It is triggered by the volume of requests arriving in a short window; normal visits never trigger it
- While frozen, nothing can be read or written; the page only says the content is being organised
- **A freeze does not lift itself.** Only the site owner can restore it, and only after the traffic has settled — restoring too early simply freezes again
- A freeze affects access only: your account, works and comments are untouched and everything is back to normal afterwards

---

## 15. FAQ

1. **Why can't I see "Control panel"?** It is an administrator-only interface — see section 10.
2. **Why can't I like or post?** Check that you are signed in (guests can only browse).
3. **Why do scores and ranks change?** Scoring is dynamic and recalculated when a work's data updates — see the [Scoring Standard](/docs/scoring).
4. **The AI says my calls are used up.** See section 4 of the [AI Guide](/docs/ai); quota resets per calendar day.
5. **My work is not listed / is in the wrong category.** See the [Admission Rules](/docs/admission) and tell us through "Feedback".
6. **Can't find the explanation you need?** Ask through "Feedback" and we will add it to the documents.
7. **Why is there no AI summary on the search page?** Three normal cases: the keyword matched nothing; you turned it off under "Mine → Search"; or the site's daily summary allowance is used up (it returns the next day).

---

## 16. Security

1. **Other sites cannot act on your behalf.** Writes forged from another origin are rejected; normal use inside this site is unaffected. When origin information is missing (for example an in-app browser) the request is allowed, so nothing breaks.
2. **A double click counts once.** If you tap submit several times on a slow network, the server runs it once and the rest receive "already submitted" — no duplicate quota use, no duplicate posts.
3. **These pages cannot be embedded elsewhere**, so nobody can wrap the interface in a fake page to harvest clicks.
4. **Extensions can change the page, not the verdict.** A browser extension or userscript can alter what you see, but authorship, permissions, quotas and scores are all re-checked on the server, which never trusts values reported by the page. On startup the page also looks for foreign scripts; if it finds any it records and warns, without blocking the site.

---

## 17. Authorship and claiming

1. A work's author is no longer assumed to be whoever posted it. On import or submission, the site reads the page title, description, signature and HTML comments, builds a normalised text, and asks a model whether it is original, derivative, or someone else's work presented as one's own.
2. **Original**: imported directly, no further questions.
3. **Derivative**: imported directly, filed under the Derivative board; the community poster stays as the signature.
4. **Someone else's work** (repost, forwarding, or a different author named in comments or metadata): stored but not listed until authorship is confirmed.
5. The original author is first extracted from the text; if that fails, the submitter must fill it in. Either way, the site asks whether that author is a Kimi community user.
6. If yes, the site searches users with the submitter's own login, shows the avatar and name for confirmation, and allows picking from a list instead.
7. On confirmation, a claim comment is posted as the submitter under that author's **latest post**, containing a one-time claim link valid for 3 days; expired links are voided and the work is flagged for re-confirmation. If the author has no posts, it goes under the work itself.
8. The claim link verifies identity with a Kimi App QR scan: only whether the scanned account matches the claimed author. No site account is needed and no login state is stored. On success the signature becomes the original author and the work goes live.
9. If not a community user, the work is listed under the external author name provided.
10. Decisions rely only on the work text and page metadata; without evidence the work is treated as original. Disputes can be raised through in-site feedback.
11. Admins can open "pending claims" in the admin panel to see works without confirmed authorship, search an author and assign, which lists the work immediately.

---

**Related documents**: [AI Guide](/docs/ai) · [Community Guidelines](/docs/community) · [Scoring Standard](/docs/scoring) · [Admission Rules](/docs/admission) · [Terms of Service](/docs/terms) · [Privacy Policy](/docs/privacy) · [Data Transfer Notice](/docs/transfer) · [Changelog](/docs/changelog)

> Last updated: 2026-12-04
