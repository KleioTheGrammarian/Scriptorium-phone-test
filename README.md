# Scriptorium phone test

A page that runs [Scriptorium](https://github.com/KleioTheGrammarian/Language-Scriptorium)'s own code in a phone's browser: LSJ, the Iliad,
cards, scansion and the heart of OdyCy. It says how fast that is and whether the phone keeps the data. It's for deciding how to build a
version for phones, and isn't that version.

Nothing is sent anywhere. The page loads Python (Pyodide) from jsdelivr.net, and everything else from its own address.

## The app

The folder `app` has the phone app itself, as far as it's built: `https://<your name on GitHub>.github.io/scriptorium-phone-test/app/`.
It's made by `maintenance/build_phone.py` in Scriptorium's own folder, which says more in `docs/phone.md`. Don't change anything in
it by hand: the app checks every file. It has nothing to do with the test page, and each keeps its files apart from the other's.

## Put it online

It needs a secure address (https), as phones give a page storage of its own only there. GitHub Pages does that:

1. Make a new public repository on GitHub, called `scriptorium-phone-test`, and push this folder to it.
2. In that repository: **Settings → Pages → Source: Deploy from a branch → main, / (root) → Save**.
3. After a minute or two the page is at `https://<your name on GitHub>.github.io/scriptorium-phone-test/`.

Search engines are asked to leave it out, but anyone with the address can open it. Delete the repository when the test is over.

## What to do on each device

The page lists it, for the device it's opened on. In short:

1. Start the test, and copy the result.
2. Close the page, open it again, and start the test once more. **The second start is the one that counts.**
3. Install it (Add to Home screen), and start the test from its icon. On an iPhone it downloads once more there.
4. Turn on airplane mode, and start it from the icon.
5. Run the longer test for at least 10 minutes.
6. Open it again after a week.

## What's good enough

| | Good | Then |
|---|---|---|
| Start, the second time | under 5 seconds | the plan goes ahead as it is |
| A word in LSJ | under 0.2 seconds | |
| The longer test | no crash, and the last rounds as fast as the first | |
| After a week | the data is still there | |
| OdyCy | over 100 words a second | your own texts can be read on the phone |

If the start is slower, the first screen and reviewing cards would be written in TypeScript instead.

## The files

`index.html` and `page.js` are the page, `worker.js` runs Python and keeps the files in the phone's storage, `sw.js` makes it work offline.
`py/work.py` is what's asked of Scriptorium, `py/net.py` is OdyCy's network with NumPy, and `data/right.json` has the answers a computer
gives. `make.py` made `data/` and `py/core.zip`. After changing a file that `sw.js` keeps, count up the number in its `NAME`.
