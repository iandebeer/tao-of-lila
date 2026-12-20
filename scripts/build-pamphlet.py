"""Copy the approved illustrated pamphlet to the historical local output path.

The PDF in docs/ is the canonical publication; the Markdown introduction is
its accessible reading-room transcript. Do not regenerate the old text edition.
Run from any directory with Python 3.
"""
from pathlib import Path
from shutil import copyfile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'docs/Dao-of-Leela-The-Bookshop-Pamphlet.pdf'
OUTPUT = ROOT / 'output/pdf/tao-of-leela-pamphlet.pdf'


def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    copyfile(SOURCE, OUTPUT)
    print(OUTPUT)


if __name__ == '__main__':
    main()
