# Using Jot It on your phone

The phone version keeps notes on the phone and works offline. When there is a
connection, it syncs with your computer through a private GitHub repository.

Two repositories are involved. **Keep them separate:**

| Repository | Holds | Visibility |
|---|---|---|
| `jot-it` | The app's code | Public (free GitHub Pages needs this) |
| `my-notes` (any name) | Your notes | **Private** |

`notes/` is git-ignored, so your notes don't go into the code repository.

## 1. Make a place for your notes

On GitHub, create a new **private** repository, such as `my-notes`. It can be empty.

## 2. Make an access token

GitHub > Settings > Developer settings > Personal access tokens > Fine-grained tokens:

- Repository access: **Only select repositories**, then your notes repository
- Permissions: **Contents: Read and write**, nothing else
- Expiration: after your finals, for example

The token is shown once. You will need it on each device.

## 3. Connect your computer

In the app, choose **Settings > Set up sync**, then enter `your-name/my-notes` and the token.

## 4. Publish the phone app

Put this project in a public repository named `jot-it`. In its
**Settings > Pages**, set Source to **GitHub Actions**. Each push to `main` then
tests and publishes the app at `https://your-name.github.io/jot-it/`.

## 5. Install it on the phone

1. Open that address: Safari on iPhone, Chrome on Android.
2. Choose **Share > Add to Home Screen** (iPhone) or **Install app** (Android).
3. Open it **from the home screen**, then choose **Get my notes from another device**.

On iPhone, use the home screen app, not the Safari tab. They store notes
separately, and Safari may clear a site's data after a week without visits.

## How syncing behaves

- It runs when you open the app, a few seconds after you stop typing, and every
  30 seconds while the app is open. A closed app doesn't sync.
- Edits to different parts of a note are combined. If the same line changed on
  both devices, both versions are kept and marked as unfinished.
- If one device deletes a note and the other edits it, the edit is kept.
- If markup settings change on both devices, the synced ones are used.
- Trash and the `.history` folder stay on each device. The repository's commits
  are a second history.
- GitHub can technically read a private repository; the notes are not encrypted.
- Lost your phone? Delete the token on GitHub to cut off its access.
