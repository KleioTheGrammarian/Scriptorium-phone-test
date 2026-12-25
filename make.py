"""Makes data/ and py/core.zip for the test page:   python make.py <Scriptorium's folder> <a data folder with lexicon.db and library.db> <odycy.npz>

Only what may be passed on goes in: LSJ, the Iliad and OdyCy's weights (CREDITS.md). It never changes the folders it's given."""
import ast
import gzip
import json
import os
import shutil
import sqlite3
import sys
import tempfile
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ILIAD = "urn:cts:greekLit:tlg0012.tlg001"
PART = 20_000_000                                           # (GitHub's upload page takes files of up to 25 MB)
RESOURCES = ("lengths", "other_headwords.tsv")


def smaller(source: str, to: str, *sql: str):
    """A copy of a database with less in it, in the mode that a browser's storage can do."""
    shutil.copy(source, to)
    db = sqlite3.connect(to)
    for x in sql:
        db.execute(x)
    db.commit()
    db.execute("PRAGMA journal_mode = DELETE")
    db.execute("VACUUM")
    db.close()


def core(program: str) -> int:
    """py/core.zip: every module of Scriptorium that needs no window, and the resources they read here."""
    mods = {}
    for folder, _, files in os.walk(os.path.join(program, "scriptorium")):
        for f in files:
            if f.endswith(".py"):
                path, uses = os.path.join(folder, f), set()
                with open(path, encoding="utf-8") as x:
                    for n in ast.walk(ast.parse(x.read())):
                        if isinstance(n, ast.Import):
                            uses |= {a.name for a in n.names}
                        elif isinstance(n, ast.ImportFrom) and n.module:
                            uses |= {n.module, *(f"{n.module}.{a.name}" for a in n.names)}
                mods[os.path.relpath(path, program)[:-3].replace(os.sep, ".").removesuffix(".__init__")] = (path, uses)
    windows = {m for m, (_, uses) in mods.items() if {u.split(".")[0] for u in uses} & {"tkinter", "PIL", "winreg", "ctypes"}}
    while more := {m for m, (_, uses) in mods.items() if m not in windows and uses & windows}:
        windows |= more
    with zipfile.ZipFile(os.path.join(HERE, "py", "core.zip"), "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for m, (path, _) in mods.items():
            if m not in windows:
                z.write(path, os.path.relpath(path, program))
        for name in RESOURCES:
            at = os.path.join(program, "resources", name)
            for path in [at] if os.path.isfile(at) else [os.path.join(d, f) for d, _, fs in os.walk(at) for f in fs]:
                z.write(path, os.path.relpath(path, program))
    return len(mods) - len(windows)


def main():
    program, data, weights = sys.argv[1:]
    out = os.path.join(HERE, "data")
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    print(core(program), "modules in core.zip")
    listed = {}
    with tempfile.TemporaryDirectory() as tmp:
        from_library = [f"DELETE FROM {t} WHERE urn <> '{ILIAD}'" for t in ("works", "passages", "work_forms", "sections")]
        smaller(os.path.join(data, "lexicon.db"), os.path.join(tmp, "lexicon.db"), "DELETE FROM entries WHERE dict <> 'lsj'", "DELETE FROM shortdefs")
        smaller(os.path.join(data, "library.db"), os.path.join(tmp, "library.db"), *from_library, "DELETE FROM catalog",
                "DELETE FROM names", "DELETE FROM positions")
        shutil.copy(weights, os.path.join(tmp, "odycy.npz"))
        for name in ("library.db", "lexicon.db", "odycy.npz"):
            with open(os.path.join(tmp, name), "rb") as f:
                whole = f.read()
            packed, parts = gzip.compress(whole, 9, mtime=0), []
            for k in range(0, len(packed), PART):
                parts.append(f"{name}.gz.{k // PART + 1}")
                with open(os.path.join(out, parts[-1]), "wb") as f:
                    f.write(packed[k:k + PART])
            listed[name] = {"size": len(whole), "packed": len(packed), "parts": parts}
            print(f"{name:12}{len(whole) / 1e6:7.1f} MB, packed {len(packed) / 1e6:5.1f} MB in {len(parts)}")
    with open(os.path.join(out, "files.json"), "w", encoding="utf-8") as f:
        json.dump(listed, f, indent=1)


if __name__ == "__main__":
    main()
