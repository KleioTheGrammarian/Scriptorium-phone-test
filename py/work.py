"""What the test asks of Scriptorium's own code. The page runs it in the browser; `python py/work.py <Scriptorium> <data>` runs the
same on a computer and prints the answers, which data/right.json keeps: that's how the page knows whether a phone's are right."""
import json
import os
import sqlite3
import time

ILIAD = "urn:cts:greekLit:tlg0012.tlg001"


class Connection(sqlite3.Connection):
    """SQLite without its write-ahead log, which needs memory that programs share: a browser's storage has none."""

    def execute(self, sql, *args):
        return super().execute("PRAGMA journal_mode = TRUNCATE" if "journal_mode" in sql.lower() else sql, *args)


def without_wal():
    first = sqlite3.connect
    if getattr(first, "ours", False):
        return

    def connect(*args, **named):
        return first(*args, **{"factory": Connection, **named})
    connect.ours = True
    sqlite3.connect = connect


class Work:
    def __init__(self, data: str):
        without_wal()
        from scriptorium.texts.dictionaries import Lexicon
        from scriptorium.texts.library import Library
        self.data = data
        self.lexicon, self.library = Lexicon(os.path.join(data, "lexicon.db")), Library(os.path.join(data, "library.db"))
        self.words = [r[0] for r in self.library.db.execute(
            "SELECT DISTINCT l.lemma FROM work_forms w JOIN lemmas l ON l.id = w.lemma_id WHERE l.id % 41 = 0 ORDER BY l.id LIMIT 150")]
        self.passages = self.metres = None

    # each gives (its answer, and how long single things took in milliseconds, if that's of interest)
    def open(self):
        from scriptorium.texts.passages import is_verse, paginate
        from scriptorium.texts.scansion import text_metres
        self.passages = p = self.library.passages(ILIAD)
        self.pages = paginate(p)
        self.metres = text_metres(p, "grc", is_verse(p), self.library.lemmas(), self.pages[0], self.library.morphs())
        return [len(p), len(self.pages)], None

    def lookup(self):
        """LSJ's whole entry for 150 words, one after another, as if each was tapped."""
        took, found = [], 0
        for w in self.words:
            t = time.perf_counter()
            found += sum(len(self.lexicon.runs(e["id"])) for e in self.lexicon.entries(w, "lsj")[:1])
            took.append((time.perf_counter() - t) * 1000)
        return found, took

    def scan(self, page: int = 0):
        a, b = self.pages[page]
        lines = [self.metres.scan(i, self.passages[i][3]) for i in range(a, b) if self.passages[i][2] == "l"]
        return [len(lines), sum(x is not None for x in lines), sum(len(x.syllables) for x in lines if x)], None

    def search(self):
        from scriptorium.texts import search
        from scriptorium.texts.parsed import Parsed
        q = search.Query("grc", (search.Part("μῆνις", False, ()),), "within", 10, False, ("", ""))
        found = search.find(os.path.join(self.data, "library.db"), q, Parsed("grc", self.library.lemmas(), self.library.morphs(), None))
        return sum(x[0] == "place" for x in found), None

    def cards(self):
        """A new card file with 60 cards, 40 answers, and how much of the Iliad they cover."""
        from scriptorium.core import scheduler
        from scriptorium.core.store import Store
        from scriptorium.core.vocab import Vocab
        path = os.path.join(self.data, "try.db")
        if os.path.exists(path):
            os.remove(path)
        store, took = Store(path), []
        for w in self.words[:60]:
            store.add(w, "a meaning", now=1e9)
        store.save()
        for k, card in enumerate(store.due_cards(2e9, 40)):
            t = time.perf_counter()
            store.save_review(card, scheduler.schedule(card.sched, 1 + k % 10, 2e9), 1 + k % 10)
            took.append((time.perf_counter() - t) * 1000)
        cover = Vocab(store, self.library, self.lexicon).coverage(ILIAD)
        store.db.close()
        return [len(took), cover.unique, cover.tokens, *cover.unique_by_level], took

    # for the reader on the page
    def page(self, n: int):
        a, b = self.pages[n]
        lemmas, out = self.library.lemmas(), []
        for i in range(a, b):
            _, cite, kind, text, toks = self.passages[i]
            if kind == "l":
                out.append([cite, text, [[s, e, lemmas[lid][0] if lid in lemmas else ""] for s, e, lid, *_ in toks]])
        return out

    def entry(self, word: str):
        its = self.lexicon.entries(word, "lsj")[:1]
        return ["".join(text for text, *_ in self.lexicon.runs(its[0]["id"]))[:900]] if its else [""]


def visits(path: str, now: float) -> list:
    """When this phone opened the test before, from a file that Python's SQLite wrote: whether the data stays."""
    db = sqlite3.connect(path)
    db.execute("CREATE TABLE IF NOT EXISTS visits (at REAL)")
    before = [r[0] for r in db.execute("SELECT at FROM visits ORDER BY at")]
    db.execute("INSERT INTO visits VALUES (?)", (now,))
    db.commit()
    db.close()
    return before


STEPS = ("open", "lookup", "scan", "search", "cards")

if __name__ == "__main__":
    import shutil
    import sys
    import tempfile
    sys.path[:0] = [sys.argv[1]]
    sys.stdout.reconfigure(encoding="utf-8")
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        for f in ("lexicon.db", "library.db"):
            shutil.copy(os.path.join(sys.argv[2], f), tmp)
        w, right = Work(tmp), {}
        for step in STEPS:
            t = time.perf_counter()
            right[step], took = getattr(w, step)()
            print(f"{step:8}{(time.perf_counter() - t) * 1000:8.0f} ms   {right[step]}" + (f"   slowest {max(took):.1f} ms" if took else ""))
        print(len(w.words), "words;", w.page(0)[0], w.entry("μῆνις")[0][:80])
        import net
        with open(os.path.join(sys.argv[2], "odycy.npz"), "rb") as f:
            n = net.Net(f.read())
        t = time.perf_counter()
        right["odycy"] = n.read()
        print("odycy", right["odycy"], round(n.words / (time.perf_counter() - t)), "words a second")
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "right.json"), "w", encoding="utf-8") as f:
            json.dump(right, f)
        w.library.db.close()
