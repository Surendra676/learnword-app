# How LearnWord works

This is the plain-English guide to LearnWord. Read it once and you'll be able to explain the whole system to anyone.

## The one-sentence version

LearnWord is a small web app on your iPhone that saves English words into a **private GitHub repo**. **GitHub Actions** (free robots that run code on GitHub's computers) ask **Google Gemini** to write each word's pronunciation, meaning and examples. Every morning, another robot picks the day's words with the **Smart mix** and books the reminders with **ntfy**, which pings your phone at exact times.

## The big picture

```
   iPhone                         GitHub                                 Outside services
 ┌───────────────┐   save    ┌──────────────────────────────┐
 │ LearnWord app │──────────▶│ learnword-words (PRIVATE)    │
 │ (web app on   │◀──────────│  words.json  settings.json   │
 │  home screen) │   read    │  schedule.json               │
 └───────▲───────┘           │                              │   "write a card"
         │ opens ?add=word   │  Robot 1: fill-cards ────────┼──────────────▶ Google Gemini
 ┌───────┴───────┐           │  (runs when a word is saved) │◀──────────────  (free tier)
 │ Siri Shortcut │           │                              │
 └───────────────┘           │                              │
 ┌───────────────┐           │  Robot 2: daily-plan ────────┼──────────────▶ ntfy.sh
 │  ntfy app     │◀──────────┼──(runs every morning)        │  "send this at 8:14 AM"
 └───────────────┘   ping    └──────────────────────────────┘
                              learnword-app (PUBLIC): only the app's code, hosted free on GitHub Pages
```

## Why two repos?

| Repo | Public or private | What's in it | Why |
| --- | --- | --- | --- |
| `learnword-app` | Public | The app's screens and buttons (HTML, CSS, JavaScript) | Free GitHub Pages hosting needs a public repo. There's no personal data in it. |
| `learnword-words` | Private | Your words, your settings, and the robots | Only you can see it. |

The app on your phone talks to the private repo using a **token**, which works like a password that only opens that one repo. The token is saved only on your phone, never in the code.

## A word's journey, step by step

1. **You save "bite the bullet"** in the app, or say "Hey Siri, log a word". The Siri Shortcut just opens the app at `…/learnword-app/?add=bite%20the%20bullet`, and the app saves it the same way the Save button does.
2. **The app adds it to `words.json`** in the private repo with `status: "pending"`. (`js/github.js` does this.)
3. **GitHub notices that `words.json` changed** and starts Robot 1 (`.github/workflows/fill-cards.yml`).
4. **Robot 1 runs `scripts/fill_cards.py`.** It sends the word to Gemini (`scripts/gemini.py`) and gets back syllables, a meaning and 3 mini conversations as JSON. It saves them and sets `status: "ready"`.
5. **Same-day boost:** Robot 1 also books 2 extra reminders for the new word with ntfy: about 2 hours later, and at 8 PM.
6. **The app checks every 10 seconds**, and the card appears on its own after about a minute.
7. **Around 5 AM the next day, Robot 2** (`.github/workflows/daily-plan.yml`) runs `scripts/plan_day.py`. It uses the Smart mix to choose today's words and times, then hands every reminder to ntfy with its exact delivery time.
8. **ntfy pings your iPhone** at each time. You tap, the word card opens, and you tap **Knew it** or **Still learning**. That updates the word's review schedule in `words.json`.

## Every file, explained

### `learnword-app` (public)

| File | What it does |
| --- | --- |
| `index.html` | The page skeleton: the top bar, an empty area where screens appear, and the lines that let the iPhone treat it like an app. |
| `css/style.css` | All the colors, sizes and spacing. Supports dark mode. |
| `js/app.js` | The screens and what each button does: Home (save + list), Word card, Settings, Setup. It also holds the "Knew it / Still learning" logic, and `handleSiriLink()`, which saves a word that arrives in the address (`?add=…`) from the Siri Shortcut. |
| `js/github.js` | The only code that talks to GitHub. It reads and saves JSON files in your private repo. If two saves happen at the same moment, it re-reads and tries again, so nothing gets overwritten. |
| `js/speech.js` | Plays words out loud with the iPhone's built-in American voice, at normal speed (🔊) and slow speed (🐢). |
| `manifest.webmanifest`, `icons/` | The app's name and icon for the home screen. |
| `SETUP.md` | One-time setup steps. |

### `learnword-words` (private)

| File | What it does |
| --- | --- |
| `words.json` | **Your data.** Every word with its card and review progress. |
| `settings.json` | Your reminder pattern and hours. The app's Settings screen edits it. |
| `schedule.json` | Today's planned reminders, shown as "Today's lineup" in Settings. |
| `scripts/common.py` | Shared helpers: file paths, the time zone, default settings, and the review ladder. |
| `scripts/gemini.py` | Asks Gemini for a word card and forces the answer into a fixed JSON shape. If a model name stops working, it tries the next one. |
| `scripts/fill_cards.py` | Robot 1's brain: fills every pending word and books the same-day boost. (It can also add a word sent directly to GitHub, a backup way in that the Siri Shortcut doesn't use.) |
| `scripts/smart_mix.py` | **The algorithm.** Picks which words and which times. Pure logic, so it's easy to test. |
| `scripts/plan_day.py` | Robot 2's brain: runs the Smart mix for today and books the reminders with ntfy. |
| `scripts/notify.py` | Sends one notification to ntfy, either now or at a scheduled time. |
| `scripts/commit_and_push.sh` | Saves the robots' changes back to the repo. If you saved from the app at the same moment, your change wins. |
| `.github/workflows/fill-cards.yml` | Says **when** Robot 1 runs: when `words.json` changes (from the app or the Siri link), or when you tap "Run workflow". |
| `.github/workflows/daily-plan.yml` | Says **when** Robot 2 runs: every day at 10:00 UTC (4 AM Central in winter, 5 AM in summer). |
| `tests/test_smart_mix.py` | 8 automatic checks that the Smart mix behaves correctly. |

## The Smart mix algorithm

Each morning has a number of reminder slots (for example, 2 in the morning and 4 at random times). They're filled in this order:

1. **Throwback:** 1 random word older than 7 days.
2. **Due:** words you've tapped before whose review day has arrived, most overdue first.
3. **New:** words saved in the last 7 days. Due and new words take turns.
4. **Weighted random** for any slots left. Every word gets "lottery tickets": `tickets = max(1, 10 / (1 + age_in_days / 7))`. A word from today has 10 tickets, a 1-week-old word has 5, and a 2-month-old word has about 1. Repeats are allowed.

Then the list is shuffled.

**The review ladder (the Leitner system):** every word sits on a step, and each step has a waiting time: 1, 2, 4, 7, 15 and 30 days. **Knew it** moves the word up one step. **Still learning** sends it back to step 1. If you never tap anything, words just come up through the New, Throwback and weighted-random buckets, so it still works.

**Times:** morning reminders land on random minutes between your morning start and end (7 to 9 AM by default). Random ones land between the end of the morning and your last-reminder hour (9 PM by default).

## Why it's built this way

- **$0 to run.** GitHub Pages, GitHub Actions, ntfy and Gemini's free tier are all free at this size.
- **No server to look after.** GitHub's robots wake up only when needed.
- **Your data is a plain file you own.** `words.json` can be read by anything, and Git keeps a full history.
- **GitHub's timing can be late, but ntfy's isn't.** The morning robot may start a few minutes late, but each reminder is booked for an exact time, and ntfy holds it until then (up to 3 days ahead).

## Limits to know

- New words get their card about 30 to 60 seconds after saving, not instantly. That's the time it takes the robot to start.
- On Gemini's free tier, Google may use the words you send to improve its models.
- Tapping a notification opens the word in Safari, not the home-screen app (an iPhone rule). Do the Setup screen once in Safari too. The notification itself already shows the syllables, meaning and an example.
- Gemini can make mistakes with pronunciation. If a card looks wrong, delete the word and save it again.

## How it could grow

To let other people use it, the main change would be swapping `words.json` in a GitHub repo for a real database with user accounts, such as Supabase or Firebase. The Smart mix, the Gemini prompt and the screens would stay almost the same.
