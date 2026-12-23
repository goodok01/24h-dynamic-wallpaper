#!/usr/bin/env python3
"""Pack 2–96 prepared sRGB JPEGs into one time-based macOS Dynamic Desktop.

Usage: python3 heic.py frames/ day.heic [--first 1800]
Requires FFmpeg with libx265. Use equally spaced HHMM.jpg names from 0000
at whole-minute intervals, with the same even width and height for every file.
"""

import argparse
import base64
import os
from pathlib import Path
import plistlib
import re
import shutil
import struct
import subprocess
import sys
import tempfile


def minute(hhmm):
    if not re.fullmatch(r"(?:[01][0-9]|2[0-3])[0-5][0-9]", hhmm):
        raise ValueError(f"Invalid HHMM time {hhmm!r}")
    return int(hhmm[:2]) * 60 + int(hhmm[2:])


def schedule(directory, first):
    files = {}
    for path in directory.iterdir():
        if path.is_file() and path.suffix.lower() in (".jpg", ".jpeg"):
            m = minute(path.stem)
            if m in files:
                raise ValueError(f"Duplicate time {path.stem}")
            files[m] = path
    n = len(files)
    if not 2 <= n <= 96 or 1440 % n:
        raise ValueError(f"Expected 2–96 JPEGs at whole-minute intervals, found {n}")
    times = sorted(files)
    if times != list(range(0, 1440, 1440 // n)):
        raise ValueError("Use an evenly spaced day starting at 0000.jpg")
    noon = min(times, key=lambda m: abs(m - 720))
    cover = noon if first is None else minute(first)
    if cover not in files:
        raise ValueError(f"No image at {first}")
    # Store the cover as primary item 1. Apple indexes images from zero.
    k = times.index(cover)
    order = times[k:] + times[:k]
    ids = {m: i for i, m in enumerate(order)}
    clock = {
        "ti": [{"t": m / 1440, "i": ids[m]} for m in times],
        "ap": {"l": ids[noon], "d": ids[0]},
    }
    plist = plistlib.dumps(clock, fmt=plistlib.FMT_BINARY, sort_keys=False)
    xmp = (
        '<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>'
        '<x:xmpmeta xmlns:x="adobe:ns:meta/">'
        '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
        '<rdf:Description rdf:about="" xmlns:apple_desktop="http://ns.apple.com/namespace/1.0/" '
        f'apple_desktop:h24="{base64.b64encode(plist).decode("ascii")}"/>'
        '</rdf:RDF></x:xmpmeta><?xpacket end="w"?>'
    ).encode("utf-8")
    return [files[m] for m in order], xmp


def atom(data, name):
    """Read one ordinary, non-fragmented MP4 atom emitted by our FFmpeg call."""
    offset = 0
    while offset + 8 <= len(data):
        size, tag = struct.unpack_from(">I4s", data, offset)
        if size < 8 or offset + size > len(data):
            break
        if tag == name:
            return data[offset + 8:offset + size]
        offset += size
    raise ValueError(f"Missing or invalid FFmpeg atom {name!r}")


def encode(path, tmp):
    # One independent HEVC still per file. Keep parameter sets in hvcC only.
    cmd = [
        "ffmpeg", "-loglevel", "error", "-nostdin", "-y", "-xerror",
        "-threads", "2", "-f", "image2pipe", "-c:v", "mjpeg", "-i", "pipe:0",
        "-filter_threads", "2", "-frames:v", "1", "-an", "-map_metadata", "-1",
        "-vf", "scale=iw:ih:in_range=full:out_range=full:in_color_matrix=bt601:"
        "out_color_matrix=bt709:flags=accurate_rnd+full_chroma_inp+full_chroma_int+bicubic,"
        "format=yuv420p",
        "-colorspace", "bt709", "-color_range", "pc", "-color_primaries", "bt709",
        "-color_trc", "iec61966-2-1", "-c:v", "libx265", "-preset", "ultrafast",
        "-crf", "19", "-profile:v", "mainstillpicture", "-x265-params",
        "log-level=error:pools=4:frame-threads=1:keyint=1:total-frames=1:info=0:"
        "range=full:colorprim=bt709:transfer=iec61966-2-1:colormatrix=bt709:chromaloc=1",
        "-tag:v", "hvc1", "-bsf:v", "filter_units=remove_types=32|33|34", str(tmp),
    ]
    with path.open("rb") as source:
        result = subprocess.run(cmd, stdin=source, stderr=subprocess.PIPE)
    if result.returncode:
        raise ValueError(f"{path.name} encoding failed\n{result.stderr.decode(errors='replace')[-1200:]}")
    data = tmp.read_bytes()
    stbl = data
    for tag in (b"moov", b"trak", b"mdia", b"minf", b"stbl"):
        stbl = atom(stbl, tag)
    entry = atom(atom(stbl, b"stsd")[8:], b"hvc1")
    dimensions = struct.unpack_from(">HH", entry, 24)
    config = atom(entry[78:], b"hvcC")
    sample = atom(data, b"mdat")
    sizes = atom(stbl, b"stsz")
    fixed, count = struct.unpack_from(">II", sizes, 4)
    if count != 1 or len(sample) != (fixed or struct.unpack_from(">I", sizes, 12)[0]):
        raise ValueError(f"Expected a single HEVC sample for {path.name}")
    if len(config) < 23 or config[0] != 1 or not sample:
        raise ValueError(f"Invalid HEVC configuration or sample for {path.name}")
    return dimensions, config, sample


def u16(n):
    return struct.pack(">H", n)


def u32(n):
    return struct.pack(">I", n)


def box(tag, data):
    return u32(8 + len(data)) + tag + data


def full(tag, data, version=0, flags=0):
    return box(tag, u32((version << 24) | flags) + data)


def metadata(dimensions, configs, lengths, start):
    # Image items 1..n and one MIME item describing the primary image.
    n = len(configs)
    hdlr = full(b"hdlr", u32(0) + b"pict" + bytes(13))
    dinf = box(b"dinf", full(b"dref", u32(1) + full(b"url ", b"", flags=1)))
    pitm = full(b"pitm", u16(1))
    entries = [full(b"infe", u16(i) + u16(0) + b"hvc1\0", 2) for i in range(1, n+1)]
    entries.append(full(b"infe", u16(n+1) + u16(0) + b"mime\0application/rdf+xml\0", 2))
    iinf = full(b"iinf", u16(n+1) + b"".join(entries))
    iref = full(b"iref", box(b"cdsc", u16(n+1) + u16(1) + u16(1)))

    unique = list(dict.fromkeys(configs))
    props = [
        full(b"ispe", struct.pack(">II", *dimensions)),
        full(b"pixi", bytes([3, 8, 8, 8])),
        box(b"colr", b"nclx" + struct.pack(">HHHB", 1, 13, 1, 128)),
    ]
    props.extend(box(b"hvcC", config) for config in unique)
    associations = [
        u16(i) + bytes([4, 1, 2, 3, 128 + 4 + unique.index(config)])
        for i, config in enumerate(configs, 1)
    ]
    iprp = box(b"iprp", box(b"ipco", b"".join(props)) + full(b"ipma", u32(n) + b"".join(associations)))
    extents = []
    for i, length in enumerate(lengths, 1):
        extents.append(struct.pack(">HHHHII", i, 0, 0, 1, start, length))
        start += length
    iloc = full(b"iloc", b"\x44\0" + u16(n+1) + b"".join(extents), 1)
    return full(b"meta", hdlr + dinf + pitm + iinf + iref + iprp + iloc)


def pack(directory, output, first=None):
    if output.suffix.lower() != ".heic":
        raise ValueError("Output must end in .heic")
    images, xmp = schedule(directory, first)
    if not shutil.which("ffmpeg"):
        raise ValueError("FFmpeg with the libx265 encoder is required")
    output.parent.mkdir(parents=True, exist_ok=True)
    configs, lengths = [], []
    dimensions = None
    with tempfile.TemporaryDirectory(dir=output.parent) as work:
        # Spool the samples to disk so a 96-frame 6K job uses bounded RAM.
        tmp = Path(work).resolve()
        with (tmp / "samples").open("w+b") as spool:
            for i, image in enumerate(images, 1):
                size, config, sample = encode(image, tmp / "frame.mp4")
                if dimensions is not None and size != dimensions:
                    raise ValueError(f"{image.name} has size {size}, expected {dimensions}")
                dimensions = size
                configs.append(config)
                lengths.append(len(sample))
                spool.write(sample)
                if i == 1 or i % 8 == 0:
                    print(f"Encoded {i}/{len(images)}", file=sys.stderr, flush=True)
            lengths.append(len(xmp))
            ftyp = box(b"ftyp", b"heic" + u32(0) + b"heicmif1")
            offset = len(ftyp) + len(metadata(dimensions, configs, lengths, 0)) + 8
            if offset + sum(lengths) >= 2**32:
                raise ValueError("HEIC exceeds the 32-bit offset limit. Reduce dimensions or frame count.")
            meta = metadata(dimensions, configs, lengths, offset)
            spool.seek(0)
            result = tmp / "wallpaper.heic"
            with result.open("wb") as out:
                out.write(ftyp + meta + u32(8 + sum(lengths)) + b"mdat")
                shutil.copyfileobj(spool, out)
                out.write(xmp)
        os.replace(result, output)
    print(f"{output} ({dimensions[0]}x{dimensions[1]}, {len(images)} frames, cover {images[0].stem})")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("frames_dir", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--first", metavar="HHMM", help="cover frame, default nearest 1200")
    args = parser.parse_args()
    try:
        pack(args.frames_dir, args.output, args.first)
    except (OSError, ValueError, struct.error) as error:
        parser.error(str(error))
