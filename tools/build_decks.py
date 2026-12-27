"""Convert crawled deck stats (E:\\pokar) into js/data/decks.js + assets/images/decks/*.webp.

Usage:  python -I tools\\build_decks.py [WEEK_FOLDER]   e.g. 2026-12-18
Reads E:\\pokar only (never writes there). No network access.
"""
import datetime
import json
import os
import re
import sys

from PIL import Image

SRC = r"E:\pokar"
META = os.path.join(SRC, "meta")
IMAGES = os.path.join(SRC, "images")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "js", "data")
IMG_DIR = os.path.join(ROOT, "assets", "images", "decks")
OUT_JS = os.path.join(OUT_DIR, "decks.js")
THUMB_W = 300
POKEMON = "寶可夢"
DETAIL_FIELDS = ["subcategory", "stage", "hp", "types", "skills", "weakness",
                 "resistance", "retreat_cost", "regulation", "collector_number"]


def pick_week(arg):
    weeks = sorted(d for d in os.listdir(META)
                   if re.fullmatch(r"\d{4}-\d{2}-\d{2}", d)
                   and os.path.isfile(os.path.join(META, d, "decks.json")))
    if not weeks:
        sys.exit("no meta week folders with decks.json in " + META)
    if arg:
        if arg not in weeks:
            sys.exit(f"week {arg!r} not found; available: {', '.join(weeks)}")
        return arg
    return weeks[-1]


def load_jsonl(path):
    out, bad = [], 0
    if not os.path.isfile(path):
        return out, bad
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                out.append(json.loads(line))
            except ValueError:
                bad += 1
    return out, bad


def load_card_details():
    jl, bad = load_jsonl(os.path.join(SRC, "cards.jsonl"))
    arr = []
    jp = os.path.join(SRC, "cards.json")
    if os.path.isfile(jp):
        try:
            with open(jp, encoding="utf-8") as f:
                arr = json.load(f)
            if not isinstance(arr, list):
                arr = []
        except ValueError:
            arr = []
    if len(arr) > len(jl):
        recs, src = arr, f"cards.json ({len(arr)} records)"
    else:
        recs = jl
        src = f"cards.jsonl ({len(jl)} records, {bad} unparsable lines skipped; cards.json has {len(arr)})"
    by_id = {}
    for r in recs:
        if isinstance(r, dict) and r.get("id") is not None:
            try:
                by_id[int(r["id"])] = r
            except (TypeError, ValueError):
                pass
    return by_id, src


def norm(s):
    s = (s or "").replace("Mega ", "").replace("Box", "")
    return re.sub(r"\s+", "", s)


def pick_cover(deck, has_img):
    dn = norm(deck["name"])
    match = []
    for c in deck["cards"]:
        cid, cn = c.get("card_id"), norm(c.get("name"))
        if cid is None or not cn or not has_img(cid):
            continue
        if cn in dn or dn in cn:
            match.append(c)
    # exact name match first (otherwise "Mega X ex" decks pick the pre-evolution listed earlier)
    for c in match:
        if c.get("category") == POKEMON and norm(c.get("name")) == dn:
            return c["card_id"]
    for c in match:
        if c.get("category") == POKEMON:
            return c["card_id"]
    if match:
        return match[0]["card_id"]
    for c in deck["cards"]:
        cid = c.get("card_id")
        if cid is not None and c.get("category") == POKEMON and c.get("tag") == "Core" and has_img(cid):
            return cid
    return None


def make_thumb(src, dst):
    with Image.open(src) as im:
        im.load()
        if im.mode in ("RGBA", "LA", "P") or "transparency" in im.info:
            im = im.convert("RGBA")
            bg = Image.new("RGB", im.size, (255, 255, 255))
            bg.paste(im, mask=im.split()[-1])
            im = bg
        elif im.mode != "RGB":
            im = im.convert("RGB")
        h = max(1, round(im.height * THUMB_W / im.width))
        im = im.resize((THUMB_W, h), Image.LANCZOS)
        tmp = dst + ".tmp"
        im.save(tmp, "WEBP", quality=80)
    os.replace(tmp, dst)


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    week = pick_week(sys.argv[1] if len(sys.argv) > 1 else None)
    with open(os.path.join(META, week, "decks.json"), encoding="utf-8") as f:
        raw = json.load(f)
    print(f"week folder: {week}")
    details, detail_src = load_card_details()
    print(f"card details: {detail_src}")

    # collect every non-null card id with deck-provided info (first occurrence wins)
    used = {}
    for d in raw["decks"]:
        for c in d["cards"]:
            cid = c.get("card_id")
            if cid is None:
                continue
            cid = int(cid)
            if cid not in used:
                used[cid] = c
            elif not used[cid].get("image_file") and c.get("image_file"):
                used[cid] = c

    def src_img(cid):
        fn = used[cid].get("image_file") or f"tw{cid:08d}.png"
        return os.path.join(IMAGES, fn)

    img_ok = {cid: os.path.isfile(src_img(cid)) for cid in used}

    # thumbnails
    os.makedirs(IMG_DIR, exist_ok=True)
    created = skipped = 0
    missing, failed = [], []
    for i, cid in enumerate(sorted(used), 1):
        src = src_img(cid)
        dst = os.path.join(IMG_DIR, f"{cid}.webp")
        if not img_ok[cid]:
            missing.append(cid)
        elif os.path.isfile(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
            skipped += 1
        else:
            try:
                make_thumb(src, dst)
                created += 1
            except Exception as e:  # corrupt / partial PNG
                failed.append(cid)
                img_ok[cid] = False
                print(f"  ! thumbnail failed for {cid}: {e}")
        if i % 100 == 0:
            print(f"  thumbnails {i}/{len(used)} (created {created}, skipped {skipped})")

    # cards dict
    cards_out, lacking = {}, []
    for cid in sorted(used):
        dc = used[cid]
        r = details.get(cid)
        if r is None:
            lacking.append(cid)
            entry = {"name": dc.get("name"), "category": dc.get("category")}
            entry.update({k: None for k in DETAIL_FIELDS})
            entry["products"] = None
        else:
            entry = {"name": r.get("name") or dc.get("name"),
                     "category": r.get("category") or dc.get("category")}
            entry.update({k: r.get(k) for k in DETAIL_FIELDS})
            entry["products"] = [p.get("name") for p in (r.get("products") or []) if isinstance(p, dict)]
        entry["img"] = f"assets/images/decks/{cid}.webp" if img_ok[cid] else None
        cards_out[str(cid)] = entry

    decks_out = []
    for d in raw["decks"]:
        out = {k: d.get(k) for k in ("name", "meta_share", "op_score", "avg_score", "entries",
                                     "rank_1", "rank_2", "top_4", "top_8", "top_16")}
        out["variants"] = [{"name": v.get("name"), "percentage": v.get("percentage")} for v in d.get("variants") or []]
        out["ace_specs"] = [{"name": v.get("name"), "percentage": v.get("percentage")} for v in d.get("ace_specs") or []]
        out["trend"] = [{k: t.get(k) for k in ("date", "op_score", "avg_score", "share", "entries")}
                        for t in d.get("trend") or []]
        out["cover"] = pick_cover(d, lambda cid: img_ok.get(int(cid), False))
        cl = []
        for c in d["cards"]:
            cid = c.get("card_id")
            u = c.get("usage_rate")
            cl.append({"id": int(cid) if cid is not None else None,
                       "name": c.get("name"), "category": c.get("category"),
                       "usage": round(min(float(u), 100.0), 1) if u is not None else None,
                       "avg": c.get("avg_count"), "tag": c.get("tag"), "variant": c.get("variant")})
        out["cards"] = cl
        decks_out.append(out)

    w = raw.get("week") or {}
    data = {"source": raw.get("source"),
            "week": {k: w.get(k) for k in ("label", "cycle_start", "cycle_end", "deck_count")},
            "generated": datetime.datetime.now().astimezone().isoformat(timespec="seconds"),
            "decks": decks_out,
            "cards": cards_out}
    js = "window.DECKS = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";"
    tmp = OUT_JS + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        f.write(js)
    os.replace(tmp, OUT_JS)

    img_bytes = sum(os.path.getsize(os.path.join(IMG_DIR, n)) for n in os.listdir(IMG_DIR) if n.endswith(".webp"))
    no_cover = [d["name"] for d in decks_out if d["cover"] is None]
    null_ids = sum(1 for d in decks_out for c in d["cards"] if c["id"] is None)
    print("\n=== summary ===")
    print(f"decks:                 {len(decks_out)}")
    print(f"unique card ids:       {len(used)}  (+{null_ids} deck entries with null id)")
    print(f"thumbnails created:    {created}")
    print(f"thumbnails skipped:    {skipped}")
    print(f"thumbnails missing:    {len(missing)} {missing if missing else ''}")
    if failed:
        print(f"thumbnails failed:     {len(failed)} {failed}")
    print(f"ids lacking details:   {len(lacking)} {lacking if lacking else ''}")
    print(f"decks without cover:   {len(no_cover)} {no_cover if no_cover else ''}")
    print(f"assets/images/decks total:       {img_bytes / 1048576:.2f} MB")
    print(f"decks.js size:         {os.path.getsize(OUT_JS) / 1024:.1f} KB")


if __name__ == "__main__":
    main()
