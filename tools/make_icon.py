import math
import struct
import zlib
from pathlib import Path


def chunk(kind: bytes, payload: bytes) -> bytes:
    return struct.pack(">I", len(payload)) + kind + payload + struct.pack(">I", zlib.crc32(kind + payload) & 0xFFFFFFFF)


def inside_drop(x: float, y: float) -> bool:
    # The lower bulb is a circle; a tapered quadratic shoulder reaches the point.
    dx, dy = x - 32.0, y - 41.0
    bulb = dx * dx + dy * dy <= 20.0 * 20.0
    shoulder = 4.0 <= y <= 41.0 and abs(dx) <= 0.53 * (y - 4.0)
    return bulb or shoulder


def png(size: int) -> bytes:
    scale = 4
    rows = bytearray()
    for y in range(size):
        rows.append(0)
        for x in range(size):
            covered = 0
            red = green = blue = 0
            for sy in range(scale):
                for sx in range(scale):
                    ux = (x + (sx + .5) / scale) * 64 / size
                    uy = (y + (sy + .5) / scale) * 64 / size
                    if not inside_drop(ux, uy):
                        continue
                    covered += 1
                    t = max(0.0, min(1.0, (uy - 8.0) / 50.0))
                    if t < .44:
                        q = t / .44
                        r, g, b = 255 - 31*q, 115 - 83*q, 129 - 71*q
                    else:
                        q = (t - .44) / .56
                        r, g, b = 224 - 93*q, 32 - 14*q, 58 - 20*q
                    # A slender glass highlight echoes the source SVG.
                    if 21.4 <= ux <= 29.5 and 20.0 <= uy <= 38.0 and abs(ux - (22.5 + (38.0-uy)*.32)) < 1.1:
                        r, g, b = 255, 213, 216
                    red += round(r); green += round(g); blue += round(b)
            if covered:
                count = scale * scale
                rows.extend((round(red / covered), round(green / covered), round(blue / covered), round(255 * covered / count)))
            else:
                rows.extend((0, 0, 0, 0))
    raw = bytes(rows)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def main() -> None:
    sizes = (16, 32, 48, 256)
    images = [png(size) for size in sizes]
    header_size = 6 + 16 * len(sizes)
    offset = header_size
    directory = bytearray(struct.pack("<HHH", 0, 1, len(sizes)))
    for size, data in zip(sizes, images):
        directory.extend(struct.pack("<BBBBHHII", 0 if size == 256 else size, 0 if size == 256 else size, 0, 0, 1, 32, len(data), offset))
        offset += len(data)
    out = Path(__file__).resolve().parents[1] / "desktop" / "src-tauri" / "icons" / "icon.ico"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(directory + b"".join(images))
    print(f"wrote {out} ({out.stat().st_size} bytes; sizes {sizes})")


if __name__ == "__main__":
    main()
