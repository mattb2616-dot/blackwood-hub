"""Cut one recording of the letter sounds, a to z in order with a pause between each, into public/games/christmas/sounds/a.mp3 ... z.mp3.

Usage: python3 docs/split-letter-sounds.py recording.m4a [quiet level in dB, default 32 below the loudest] [shortest pause in seconds, default 0.7]
Nothing is written unless exactly 26 sounds are found.
"""
import os, re, subprocess, sys

src = sys.argv[1]
pause = sys.argv[3] if len(sys.argv) > 3 else "0.7"


def ff(*args):
    return subprocess.run(["ffmpeg", "-hide_banner", "-i", src, *args, "-f", "null", "-"], capture_output=True, text=True).stderr


def peak(filters):
    return float(re.search(r"max_volume: (-?[\d.]+)", ff("-af", filters + ",volumedetect"))[1])


clean = "highpass=f=70"
level = sys.argv[2] if len(sys.argv) > 2 else str(peak(clean) - 32)
log = ff("-af", f"{clean},silencedetect=noise={level}dB:d={pause}")
h, m, s = re.search(r"Duration: (\d+):(\d+):([\d.]+)", log).groups()
end = int(h) * 3600 + int(m) * 60 + float(s)
starts = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", log)]
ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
edges = [0.0] + [t for pair in zip(starts, ends + [end]) for t in pair] + [end]
found = [(a, b) for a, b in zip(edges[::2], edges[1::2]) if b - a > 0.08]
print(len(found), "sounds:", " ".join(f"{a:.1f}-{b:.1f}" for a, b in found))
if len(found) != 26:
    sys.exit("Expected 26. Try another quiet level or pause length.")
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../public/games/christmas/sounds")
os.makedirs(out, exist_ok=True)
for letter, (a, b) in zip("abcdefghijklmnopqrstuvwxyz", found):
    a, b = max(0, a - 0.08), min(end, b + 0.15)
    cut = f"{clean},atrim={a}:{b},asetpts=PTS-STARTPTS"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-af", f"{cut},volume={-2 - peak(cut)}dB", "-map_metadata", "-1", "-ac", "1", "-ar", "44100", "-b:a", "64k", f"{out}/{letter}.mp3"], check=True)
