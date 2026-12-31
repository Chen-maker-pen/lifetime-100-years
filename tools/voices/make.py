"""Records the lines in lines.json into public/voices, one small mp3 each.

    pip install edge-tts        (and ffmpeg on the path)
    node tools/voices/lines.mjs && python3 tools/voices/make.py

Only lines without a recording are made, and recordings nobody needs any more
are deleted. To use a real person's voice, save their mp3 under the line's id:
it is left alone from then on.
"""
import asyncio, json, os, re, ssl, subprocess, sys, tempfile
from pathlib import Path

import edge_tts
import edge_tts.communicate as service

if os.environ.get('SSL_CERT_FILE'):
    service._SSL_CTX = service.SSL_CTX = ssl.create_default_context(cafile=os.environ['SSL_CERT_FILE'])

HERE = Path(__file__).parent
OUT = HERE.parent.parent / 'public' / 'voices'
VOICE = {'m': 'my-MM-ThihaNeural', 'f': 'my-MM-NilarNeural'}
DIGITS = ['', 'တစ်', 'နှစ်', 'သုံး', 'လေး', 'ငါး', 'ခြောက်', 'ခုနစ်', 'ရှစ်', 'ကိုး']
UNITS = [(10**6, 'သန်း', 'သန်း'), (10**5, 'သိန်း', 'သိန်း'), (10**4, 'သောင်း', 'သောင်း'), (1000, 'ထောင်', 'ထောင့်'), (100, 'ရာ', 'ရာ့'), (10, 'ဆယ်', 'ဆယ့်')]


def words(n):
    out = ''
    for size, end, link in UNITS:
        d, n = divmod(n, size)
        if d:
            out += ('' if size == 10 and d == 1 and n else DIGITS[d]) + (link if n else end)
    return out + DIGITS[n] or 'သုည'


def read(text):
    """The line as it should be read: numbers and Ks written out."""
    text = text.replace('Ks', 'ကျပ်')
    return re.sub(r'[0-9၀-၉][0-9၀-၉,]*', lambda m: words(int(m[0].replace(',', ''))), text) + '။'


# silence cut from both ends, loud enough to be heard over a market
TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03'
CHAIN = f'{TRIM},areverse,{TRIM.replace("0.03", "0.08")},areverse,loudnorm=I=-17:TP=-2:LRA=7,aresample=24000'


async def make(line, gate, tmp):
    raw = Path(tmp) / f"{line['id']}.mp3"
    part = Path(tmp) / f"{line['id']}.out.mp3"
    async with gate:
        for go in range(5):
            try:
                await edge_tts.Communicate(read(line['text']), VOICE[line['sex']]).save(str(raw))
                break
            except Exception as e:
                if go == 4:
                    print('no recording:', line['text'], repr(e)[:120], file=sys.stderr)
                    return False
                await asyncio.sleep(2 * 2**go)
        p = await asyncio.create_subprocess_exec('ffmpeg', '-v', 'error', '-y', '-i', str(raw), '-af', CHAIN, '-ac', '1', '-b:a', '32k', '-map_metadata', '-1', str(part), stderr=subprocess.PIPE)
        _, err = await p.communicate()
        if p.returncode or part.stat().st_size < 600:
            print('bad recording:', line['text'], err.decode()[:200], file=sys.stderr)
            return False
        (OUT / f"{line['id']}.mp3").write_bytes(part.read_bytes())
        return True


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    lines = json.loads((HERE / 'lines.json').read_text())
    ids = {l['id'] for l in lines}
    for f in OUT.glob('*.mp3'):
        if f.stem not in ids:
            f.unlink()
    todo = [l for l in lines if not (OUT / f"{l['id']}.mp3").exists()]
    if len(sys.argv) > 1:
        todo = todo[: int(sys.argv[1])]
    print(f'{len(todo)} to record')
    gate = asyncio.Semaphore(6)
    with tempfile.TemporaryDirectory() as tmp:
        done = await asyncio.gather(*(make(l, gate, tmp) for l in todo))
    have = sorted(f.stem for f in OUT.glob('*.mp3'))
    (OUT / 'index.json').write_text(json.dumps(have, separators=(',', ':')))
    print(f'{sum(done)} recorded, {len(have)} in all')
    sys.exit(0 if all(done) else 1)


asyncio.run(main())
