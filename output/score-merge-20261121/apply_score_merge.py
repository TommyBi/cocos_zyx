#!/usr/bin/env python3
"""Apply the confirmed production score merge on stopped database copies.

Refuses to write when the live openid match no longer equals the approved set.
Existing rows change only highest_single_game_score. New rows copy identity and
that score; beans, level, rounds and tokens are not copied from Staging.
"""
import hashlib
import json
import secrets
import shutil
import sqlite3
import sys
import time

EXPECTED_RAISES = {
    ("YOYO-YIYI妈咪", 11375, 41738),
    ("活泼的小柴犬", 5110, 22884),
    ("善良的小熊", 4355, 7984),
    ("恬静的小企鹅", 1695, 3034),
    ("Chloe杨", 2710, 3020),
    ("机灵的小海豚", 0, 30),
}
EXPECTED_INSERTS = {
    ("机灵的小熊猫", 1408),
    ("快乐的小兔子", 125),
    ("善良的小松鼠", 30),
    ("机灵的小考拉", 20),
    ("快乐的小松鼠", 20),
    ("机灵的小熊", 12),
    ("机灵的小天鹅", 10),
}


def connect(path):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    return db


def wechat_players(db):
    rows = db.execute(
        """
        SELECT * FROM players
        WHERE wechat_openid IS NOT NULL AND wechat_openid <> ''
        """
    ).fetchall()
    found = {}
    for row in rows:
        openid = row["wechat_openid"]
        if openid in found:
            raise SystemExit("duplicate wechat openid inside one database")
        found[openid] = row
    return found


def plan(prod, staging):
    production = wechat_players(prod)
    source = wechat_players(staging)
    raises = []
    inserts = []
    for openid, staged in source.items():
        current = production.get(openid)
        if current is None:
            if staged["highest_single_game_score"] > 0:
                inserts.append(staged)
            continue
        if staged["highest_single_game_score"] > current["highest_single_game_score"]:
            raises.append((current, staged))
    return raises, inserts


def signature(raises, inserts):
    raise_sig = {
        (current["nickname"], current["highest_single_game_score"], staged["highest_single_game_score"])
        for current, staged in raises
    }
    insert_sig = {(row["nickname"], row["highest_single_game_score"]) for row in inserts}
    return raise_sig, insert_sig


def table_digest(db, table):
    quoted = '"' + table.replace('"', '""') + '"'
    rows = [tuple(row) for row in db.execute("SELECT * FROM " + quoted)]
    rows.sort(key=lambda item: json.dumps(item, ensure_ascii=False, default=str))
    payload = json.dumps(rows, ensure_ascii=False, default=str)
    return hashlib.sha256(payload.encode()).hexdigest(), len(rows)


def main():
    before_path, staging_path, after_path, report_path = sys.argv[1:5]
    prod = connect(before_path)
    staging = connect(staging_path)
    if prod.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
        raise SystemExit("production integrity failed")
    if staging.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
        raise SystemExit("staging integrity failed")
    raises, inserts = plan(prod, staging)
    raise_sig, insert_sig = signature(raises, inserts)
    if raise_sig != EXPECTED_RAISES or insert_sig != EXPECTED_INSERTS:
        print("MISMATCH")
        print("raises", sorted(raise_sig))
        print("inserts", sorted(insert_sig))
        raise SystemExit(3)

    tables = [
        row[0]
        for row in prod.execute(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
        )
    ]
    before_digests = {table: table_digest(prod, table) for table in tables if table != "players"}
    before_players = prod.execute("SELECT COUNT(*) FROM players").fetchone()[0]
    columns = [row[1] for row in prod.execute("PRAGMA table_info(players)")]
    required = {
        "player_id", "device_id", "wechat_openid", "token", "nickname", "avatar_url",
        "level", "experience", "mood_bean_balance", "total_mood_beans",
        "highest_single_game_score", "stamina_current", "stamina_updated_at",
        "created_at", "updated_at", "hammer_count", "wand_count", "revive_card_count",
        "asset_revision", "security_version",
    }
    if set(columns) != required:
        raise SystemExit("unexpected player columns: " + ",".join(columns))

    shutil.copy(before_path, after_path)
    out = connect(after_path)
    out.execute("BEGIN IMMEDIATE")
    now_ms = int(time.time() * 1000)
    for current, staged in raises:
        cur = out.execute(
            """
            UPDATE players
            SET highest_single_game_score = ?
            WHERE player_id = ? AND wechat_openid = ? AND highest_single_game_score = ?
            """,
            (
                staged["highest_single_game_score"],
                current["player_id"],
                current["wechat_openid"],
                current["highest_single_game_score"],
            ),
        )
        if cur.rowcount != 1:
            raise SystemExit("score update did not match one row")
    for staged in inserts:
        player_id = "guest_" + secrets.token_hex(18)
        device_id = "wx_" + secrets.token_hex(18)
        token = secrets.token_hex(24)
        out.execute(
            """
            INSERT INTO players (
              player_id, device_id, wechat_openid, token, nickname, avatar_url,
              level, experience, mood_bean_balance, total_mood_beans, highest_single_game_score,
              stamina_current, stamina_updated_at, created_at, updated_at,
              hammer_count, wand_count, revive_card_count, asset_revision, security_version
            ) VALUES (?, ?, ?, ?, ?, ?, 1, 0, 0, 0, ?, 10, ?, ?, ?, 0, 0, 0, 0, 0)
            """,
            (
                player_id,
                device_id,
                staged["wechat_openid"],
                token,
                staged["nickname"],
                staged["avatar_url"] or "",
                staged["highest_single_game_score"],
                now_ms,
                staged["created_at"],
                staged["updated_at"],
            ),
        )
    out.execute("COMMIT")
    if out.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
        raise SystemExit("merged integrity failed")

    after_players = out.execute("SELECT COUNT(*) FROM players").fetchone()[0]
    if after_players != before_players + 7:
        raise SystemExit("player count drift")
    for table, digest in before_digests.items():
        if table_digest(out, table) != digest:
            raise SystemExit("unexpected table change: " + table)

    before_by_id = {
        row["player_id"]: tuple(row[column] for column in columns)
        for row in prod.execute("SELECT * FROM players")
    }
    score_index = columns.index("highest_single_game_score")
    changed = []
    for row in out.execute("SELECT * FROM players"):
        previous = before_by_id.get(row["player_id"])
        current = tuple(row[column] for column in columns)
        if previous is None:
            if row["level"] != 1 or row["mood_bean_balance"] != 0 or row["experience"] != 0:
                raise SystemExit("new account carried economy fields")
            changed.append(("insert", row["nickname"], row["highest_single_game_score"]))
            continue
        if current == previous:
            continue
        diffs = [columns[index] for index, (left, right) in enumerate(zip(previous, current)) if left != right]
        if diffs != ["highest_single_game_score"]:
            raise SystemExit("unexpected column change: " + ",".join(diffs))
        changed.append(("raise", row["nickname"], previous[score_index], row["highest_single_game_score"]))
    if len(changed) != 13:
        raise SystemExit("expected 13 row changes, got %s" % len(changed))

    top = out.execute(
        """
        SELECT nickname, highest_single_game_score
        FROM players
        WHERE highest_single_game_score > 0
        ORDER BY highest_single_game_score DESC, updated_at ASC, player_id ASC
        LIMIT 8
        """
    ).fetchall()
    report = {
        "raises": [
            {
                "nickname": current["nickname"],
                "from": current["highest_single_game_score"],
                "to": staged["highest_single_game_score"],
            }
            for current, staged in raises
        ],
        "inserts": [
            {"nickname": row["nickname"], "score": row["highest_single_game_score"]}
            for row in inserts
        ],
        "playerCountBefore": before_players,
        "playerCountAfter": after_players,
        "unchangedTables": sorted(before_digests),
        "top": [{"nickname": row["nickname"], "score": row["highest_single_game_score"]} for row in top],
    }
    with open(report_path, "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print("MERGE_OK")
    print(json.dumps(report["top"], ensure_ascii=False))


if __name__ == "__main__":
    main()
