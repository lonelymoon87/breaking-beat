"""Build only from the first 56.5 s. All source bounds are decoded sample indices."""
import hashlib, json, re, subprocess as sp
from pathlib import Path
import numpy as np
from dsp import estimate

rate = 44100
raw = Path('assets/raw/lobby-bgm.mp3')
out = Path('assets/lobby-bgm.mp3')
ff = ['ffmpeg', '-loglevel', 'error', '-y']
fmt = ['-f', 'f32le', '-ar', str(rate), '-ac', '2']

def decode(file):
    return np.frombuffer(sp.check_output(ff + ['-i', str(file), '-t', '56.5', *fmt, '-']), '<f4').reshape(-1, 2)

def meter(pcm):
    log = sp.run(['ffmpeg','-hide_banner','-nostats',*fmt,'-i','-','-af','ebur128=peak=true:framelog=verbose','-f','null','-'],
                 input=pcm.astype('<f4').tobytes(), stderr=sp.PIPE, check=True).stderr.decode()
    return [float(re.search(k+r':\s*([-\d.]+)',log.split('Summary:')[-1])[1]) for k in ('I','Peak')]

def grid(pcm):
    return estimate(pcm.mean(1)[::2], 92)[:2]

src = decode(raw)
bpm, phase = grid(src)
beats = 64
length = round(rate*beats*60/bpm)
# Keep the downbeat attack clear of the blend. Mix homologous pre-beat tails.
start = round(rate*(phase + 16*60/bpm - .085))
end = start+length
fade = round(.15*rate)
assert start >= fade and end <= len(src) <= 56.5*rate
loop = src[start:end].copy()
w = np.linspace(0, np.pi/2, fade)[:,None]
loop[-fade:] = loop[-fade:]*np.cos(w) + src[start-fade:start]*np.sin(w)
lufs, peak = meter(loop)
loop *= 10**(min(-14.6-lufs,-1.8-peak)/20)
# Encode with circular handles so both sides have full MP3 transform context.
pad = 4608
sp.run(ff+fmt+['-i','-','-map_metadata','-1','-c:a','libmp3lame','-b:a','80k',str(out)],
       input=np.pad(loop,((pad,pad),(0,0)),mode='wrap').tobytes(),check=True)
encoded = decode(out)
assert len(encoded)==length+2*pad
# Select the quietest matched splice within 5 ms of the nominal boundary.
indices = np.arange(pad-220, pad+221)
cost = (np.abs(encoded[indices]-encoded[indices+length-1]) +
        np.abs(encoded[indices]-encoded[indices+length])).max(1)
offset = int(indices[cost.argmin()])
audio = encoded[offset:offset+length]
lufs, peak = meter(audio)
fit, first = grid(audio)
step = np.abs(audio[0]-audio[-1]).max()
p99 = np.percentile(np.abs(np.diff(audio,axis=0)),99)
assert step < p99 and abs(fit-bpm)<.04 and abs(first-.085)<.012
info = dict(rate=rate, beats=beats, samples=length, pad=pad, offset=offset, fade=fade,
            start=start, end=end, sourceBpm=bpm, sourcePhase=phase,
            bpm=60*beats*rate/length, phase=first, measuredBpm=fit,
            lufs=lufs, peak=peak, seam=float(step), p99=float(p99),
            sha256=hashlib.sha256(out.read_bytes()).hexdigest())
Path('charts/lobby.json').write_text(json.dumps(info,indent=2)+'\n')
print(info)
