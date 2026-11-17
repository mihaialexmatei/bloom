"""Build the walkthrough: the artifact page (no doctype; the host adds it) and a standalone local copy."""
import sys
from pathlib import Path
here = Path(__file__).parent
template = (here / "walkthrough.template.html").read_text()
page = template.replace("__DATA__", (here / "walk-data.json").read_text().replace("</", "<\\/"))
(here / "bloom-walkthrough.html").write_text(page)
title, rest = page.split("\n", 1)
end = rest.index("</style>") + len("</style>")
local = f'<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n{title}\n' + rest[:end] + "\n</head>\n<body>\n" + rest[end:] + "\n</body>\n</html>\n"
Path(sys.argv[1]).write_text(local)
print(len(page), "bytes")
