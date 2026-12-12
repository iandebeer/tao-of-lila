"""Import supplied responsive artwork using catalogue identities, never filename order."""
import hashlib
import json
from pathlib import Path, PurePosixPath
import struct
import sys
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent.parent
PREFIX = '/assets/deck/'
TRIGRAM_KEYS = {'kun': 0, 'zhen': 1, 'kan': 2, 'dui': 3,
                'gen': 4, 'li': 5, 'xun': 6, 'qian': 7}


def webp_size(raw):
    assert raw[:4] == b'RIFF' and raw[8:12] == b'WEBP', 'Expected WebP'
    kind = raw[12:16]
    if kind == b'VP8 ':
        assert raw[23:26] == b'\x9d\x01\x2a', 'Invalid lossy frame'
        w, h = struct.unpack('<HH', raw[26:30])
        return w & 16383, h & 16383
    if kind == b'VP8X':
        return (1 + int.from_bytes(raw[24:27], 'little'),
                1 + int.from_bytes(raw[27:30], 'little'))
    if kind == b'VP8L':
        assert raw[20] == 47
        bits = int.from_bytes(raw[21:25], 'little')
        return (bits & 16383) + 1, ((bits >> 14) & 16383) + 1
    raise ValueError('Unsupported WebP frame')


def import_pack(archive):
    catalog = json.loads((ROOT / 'data/state-views.json').read_text())
    by_number = {h['kingWenNumber']: h for h in catalog['hexagramViews']}
    trigram_catalog = {t['trigramBinary']: t for t in catalog['trigramViews']}
    with ZipFile(archive) as pack:
        names = pack.namelist()
        assert len(names) == len(set(names)), 'Duplicate ZIP entries'
        for name in names:
            path = PurePosixPath(name)
            assert not path.is_absolute() and '..' not in path.parts, 'Unsafe ZIP path'
        deck = json.loads(pack.read('deck.json'))
        web = json.loads(pack.read('web-assets.json'))
        assert {h['number'] for h in deck['hexagrams']} == set(range(1, 65))
        assert len(deck['hexagrams']) == 64
        assert {t['id'] for t in deck['trigrams']} == set(TRIGRAM_KEYS)
        assert len(deck['trigrams']) == 8
        result = {'edition': 'Dao of Leela approved responsive web artwork · 12 December 2026',
                  'states': {}, 'hexagrams': {}, 'trigrams': {}, 'splash': {}, 'responsive': {}, 'hexagramTargets': {}}
        copies = {}

        def register(item):
            variants = sorted(item['variants'], key=lambda v: v['width'])
            assert len(variants) == 2 and len({v['width'] for v in variants}) == 2
            output = []
            for v in variants:
                name = v['path']
                assert name.endswith('.webp') and name in names
                raw = pack.read(name)
                assert len(raw) == v['bytes'], f'Byte count mismatch: {name}'
                assert webp_size(raw) == (v['width'], v['height']), f'Dimensions mismatch: {name}'
                copies[name] = raw
                output.append({**v, 'path': PREFIX + name,
                               'version': hashlib.sha256(raw).hexdigest()[:16]})
            default = output[-1]['path']
            result['responsive'][default] = output
            return default

        assert len(web['leela']) == 72
        for item in web['leela']:
            key = int(item['id'])
            assert key in range(1, 73) and str(key) not in result['states']
            result['states'][str(key)] = register(item)
        hex_files = {item['source']: item for item in web['hexagrams']}
        assert len(hex_files) == 64
        for h in deck['hexagrams']:
            canonical = by_number[h['number']]
            binary = canonical['binaryValue']
            assert h['lines_bottom_to_top'] == [(binary >> i) & 1 for i in range(6)]
            assert TRIGRAM_KEYS[h['upper']['id']] == canonical['upperBinary']
            assert TRIGRAM_KEYS[h['lower']['id']] == canonical['lowerBinary']
            width, height = deck['dimensions_px']
            for side in ('upper', 'lower'):
                x1, y1, x2, y2 = h[side]['tap_bounds_px']
                assert 0 <= x1 < x2 <= width and 0 <= y1 < y2 <= height
            result['hexagramTargets'][str(binary)] = {
                side: [round(v / deck['dimensions_px'][axis % 2] * 100, 6)
                       for axis, v in enumerate(h[side]['tap_bounds_px'])]
                for side in ('upper', 'lower')}
            result['hexagrams'][str(binary)] = register(hex_files[PurePosixPath(h['asset']).name])
        trigram_files = {item['source']: item for item in web['trigrams']}
        assert len(trigram_files) == 8
        for t in deck['trigrams']:
            binary = TRIGRAM_KEYS[t['id']]
            canonical = trigram_catalog[binary]
            assert t['lines_bottom_to_top'] == canonical['linesBottomToTop']
            assert t['hanzi'] == canonical['trigramChinese']
            result['trigrams'][str(binary)] = register(trigram_files[PurePosixPath(t['asset']).name])
        assert len(web['splash']) == 1
        result['splash']['approved'] = register(web['splash'][0])
        assert {n for n in names if n.endswith('.webp')} == set(copies)
        # Validate the whole pack before writing any public assets.
        for name, raw in copies.items():
            target = ROOT / 'app/public/assets/deck' / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(raw)
        reference = ROOT / 'docs/web-assets-source'
        reference.mkdir(parents=True, exist_ok=True)
        for name in ('START-HERE-Web-Assets.md', 'deck.json', 'web-assets.json'):
            (reference / name).write_bytes(pack.read(name))
        (ROOT / 'app/public/journey/deck-assets.json').write_text(
            json.dumps(result, indent=2, ensure_ascii=False) + '\n')
        print(f'Imported {len(copies)} unchanged WebPs: 72 Leela, 64 binary-keyed hexagrams, 8 trigrams and splash')
        print(f'Total image bytes: {sum(map(len, copies.values())):,}')


if __name__ == '__main__':
    import_pack(sys.argv[1])
