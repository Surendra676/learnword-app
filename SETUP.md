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
In the **Shortcuts** app, tap **+** and add these actions in order:
1. **Dictate Text**: Language **English (US)**, Stop Listening **After Pause**.
2. **Get Contents of URL**:
   - URL: `https://api.github.com/repos/Surendra676/learnword-words/dispatches`
   - Method: **POST**
   - Headers: `Authorization` = `Bearer YOUR_TOKEN_FROM_STEP_2` and `Accept` = `application/vnd.github+json`
   - Request Body: **JSON**, with `event_type` (Text) = `add-word`, and `client_payload` (Dictionary) containing `text` (Text) = the **Dictated Text** variable
3. **Show Notification**: `Saved ✓`

Rename the shortcut to **Log a word**. Now "Hey Siri, log a word" works, even from the lock screen.

## 8. Test it
1. Save a word in the app. After about a minute, its card should show syllables, a meaning and examples.
2. In the private repo, go to **Actions** → **Plan today's reminders** → **Run workflow**, and put `1` in "force." Reminders get booked for the rest of today.
3. If something fails, open **Actions**, tap the red ❌ run, and send Claude the error text.
