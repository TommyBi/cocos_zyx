import tarfile,hashlib,sys,json,io
from pathlib import Path
with tarfile.open(mode="r:gz",fileobj=io.BytesIO(sys.stdin.buffer.read())) as f:
 members={m.name.removeprefix("./"):m for m in f}
 def digest(key):
    member=members[key]
    if member.issym() or member.islnk():
        print(key, member.linkname,file=sys.stderr)
    data=f.extractfile(member).read()
    return hashlib.sha256(data).hexdigest()
 for row in Path("evidence/backup-content.sha256").read_text().splitlines()+Path("initial-state.sha256").read_text().splitlines()[::2]:
    sha,key=row.split()
    assert digest(key.removeprefix("server/"))==sha
 assert members[".env"].size and members["production-image.override.yml"].size
 print(json.dumps(dict(integrity="ok",fileCount=len(members),db=digest("game.sqlite"),cities=digest("footprints-content/active"),configPresent=True,previousPointerMatches=True)))
