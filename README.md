# Kilobrick

A game library that runs in the browser. Tap a cover and the game opens full screen with EmulatorJS.

## Put it online

1. In this repository open **Settings > Pages**.
2. Under **Branch** choose `main` and `/ (root)`, then **Save**.
3. After a minute or two the site is at `https://ympandalt-dotcom.github.io/EmulatorJS-test-library-ympandalt/`.

## Add games

Tap **Add games** and pick game files, images, or a `.zip` with many of both. An image with the same name as a game becomes its cover. Files stay in your browser and are never put in this repository. Only add games you have the right to use.

## Google sign-in

1. In [Google Cloud](https://console.cloud.google.com/apis/credentials) make a project and turn on the **Google Drive API**.
2. Set up the consent screen and add yourself as a test user.
3. Create an **OAuth client ID** of type **Web application**.
4. Under **Authorized redirect URIs** add the site address above, including the final `/`.
5. Paste the client ID into `config.js`. It is public, not a secret.

Sync uses a private app folder in each player's own Drive.

## Speed

Settings has Turbo, Fast and Sharp picture for 64-bit games, plus an experimental option to use several CPU cores.

Run it locally with `python3 -m http.server` and open `http://localhost:8000`. See `CREDITS.md` for the included games.
