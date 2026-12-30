# Romik

A game library that runs in the browser. Tap a cover and the game opens full screen with EmulatorJS.

## Put it online

1. In this repository open **Settings > Pages**.
2. Under **Branch** choose `main` and `/ (root)`, then **Save**.
3. After a minute or two the site is at `https://ympandalt-dotcom.github.io/EmulatorJS-test-library-ympandalt/`.

## Add games

Tap **Add games**, then **Import file** or **From direct link**. A link works only if its site allows other pages to download from it (CORS); GitHub file links do. Pick game files, images, or a `.zip` with many of both. An image with the same name as a game becomes its cover. Files stay in your browser and are never put in this repository. Only add games you have the right to use.

## Google sign-in

1. In [Google Cloud](https://console.cloud.google.com/apis/credentials) make a project and turn on the **Google Drive API**.
2. Set up the consent screen and add yourself as a test user.
3. Create an **OAuth client ID** of type **Web application**.
4. Under **Authorized redirect URIs** add the site address above, including the final `/`.
5. The client ID goes in `config.js`. It is already filled in, and it is public, not a secret.

Sync uses a private app folder in each player's own Drive.

## PS1 and PS2

PS1 plays inside Romik. Add `.chd`, `.pbp`, `.iso`, or a `.cue` together with all its `.bin` files (or a `.zip` of them). A BIOS from your own console is optional: Settings, then **PS1 BIOS**.

PS2 discs are recognised and listed, but EmulatorJS has no PS2 core, so Romik opens [TabStationToo](https://github.com/TabStationToo/TabStationToo) or [Play!](https://github.com/jpd002/Play-) in a new tab, where you pick the disc again. Use Chrome or Edge on a computer.

## 3DS

Add decrypted `.3ds`, `.cci`, `.cxi` or `.3dsx` files (`.cia` is not supported). The 3DS core is experimental and exists only in the pre-release EmulatorJS, so Romik uses the `nightly` channel for 3DS alone. It needs multi-threading: the first 3DS launch reloads the page once to turn that on. Use a fast computer with Chrome, Edge or Firefox.

**Screens:** pause a 3DS game (or open Settings) to move and resize each screen, or keep the default. Set this before starting a game.

**Controls:** choose Buttons, or Touch zones, where the place you touch decides what is pressed.

Phones and tablets automatically use the lightest 3DS settings.

## Switch files

`.nsp`, `.xci` and `.nro` files can be added to the library. Romik shows what is inside and any pictures stored openly in the file. They cannot be played: EmulatorJS has no Switch core and [Voland](https://github.com/voland-emu/Voland) cannot run games yet. Romik checks for a Voland release each time you open one.

## Speed

Settings has Turbo, Fast and Sharp picture for 64-bit games, plus an experimental option to use several CPU cores.

Run it locally with `python3 -m http.server` and open `http://localhost:8000`. See `CREDITS.md` for the included games.
