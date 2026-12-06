# LearnWord setup (one time, about 20 minutes)

Do the steps in order. Each one says exactly where to tap.

## 1. Turn on the app's website (GitHub Pages)
1. Open github.com/Surendra676/learnword-app → **Settings** → **Pages**.
2. Under "Build and deployment," set Source to **Deploy from a branch**, Branch to **main**, and folder to **/ (root)**. Tap **Save**.
3. After about a minute, the app is live at **https://surendra676.github.io/learnword-app/**

## 2. Make the phone's key (a GitHub token)
1. Go to github.com → your photo → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Name: `LearnWord phone`. Expiration: **1 year** (set yourself a reminder).
3. Repository access: **Only select repositories** → `learnword-words`.
4. Permissions → Repository permissions → **Contents: Read and write**. Leave everything else as it is.
5. Tap **Generate token** and copy it (it starts with `github_pat_`). You'll only see it once.

## 3. Get a free Gemini key
1. Go to **aistudio.google.com** and sign in with Google.
2. Tap **Get API key** → **Create API key**, then copy it.

## 4. Add the secrets to the private repo
Open github.com/Surendra676/learnword-words → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**. Add:

| Name | Value |
| --- | --- |
| `GEMINI_API_KEY` | the key from step 3 |
| `NTFY_TOPIC` | your secret channel name (Claude gave you one, like `learnword-…`) |

(Optional: `NTFY_TOKEN` if you make a free ntfy.sh account later.)

## 5. Get notifications on your iPhone
1. Install **ntfy** from the App Store.
2. Tap **+**, type your exact `NTFY_TOPIC` name, and tap **Subscribe**. Allow notifications.

## 6. Put the app on your home screen
1. In **Safari**, open https://surendra676.github.io/learnword-app/
2. On the Setup screen, paste the token from step 2 and tap **Connect**.
3. Tap the **Share** button → **Add to Home Screen**.
4. Open LearnWord from the home screen and connect once more (the home-screen app keeps its own storage).

## 7. Siri: "Hey Siri, log a word"
**How it works:** Siri listens to your word, then opens the LearnWord website with the word inside the address, for example `…/learnword-app/?add=bite%20the%20bullet`. The app reads the word from the address, saves it the same way the Save button does, and shows a green **✅ Saved** message. The shortcut holds no token or passwords: the app uses the token it already stores.

**First, make sure the app is connected in Safari** (step 6, part 2). Shortcuts opens links in Safari.

In the **Shortcuts** app, tap **+**, then add these 3 actions in order (search for each name):
1. **Dictate Text**: tap "Show More" and set Language to **English (US)**, Stop Listening to **After Pause**.
2. **URL Encode**: it should say "URL Encode **Dictated Text**". This turns spaces and symbols into a safe web format (`bite the bullet` becomes `bite%20the%20bullet`).
3. **Open URLs**: in its box, type `https://surendra676.github.io/learnword-app/?add=` and then, with no space, tap the **URL Encoded Text** variable that appears above the keyboard.

Tap the name at the top, rename it **Log a word**, and tap **Done**.

Now say **"Hey Siri, log a word,"** say your word, and Safari opens with the green ✅ Saved message.

Optional: to set the type too, use `?type=idiom&add=` in step 3 (or slang, phrase or word). Without it, the type is Auto.

## 8. Test it
1. Save a word in the app. After about a minute, its card should show syllables, a meaning and examples.
2. In the private repo, go to **Actions** → **Plan today's reminders** → **Run workflow**, and put `1` in "force." Reminders get booked for the rest of today.
3. If something fails, open **Actions**, tap the red ❌ run, and send Claude the error text.
