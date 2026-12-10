import os
import ssl
from ftplib import FTP_TLS, error_perm
from pathlib import Path

site = Path(os.environ["RUNNER_TEMP"]) / "site"
root = "/www/rp-pamyatka.ru"
with FTP_TLS(context=ssl.create_default_context(), timeout=45) as ftp:
    ftp.connect("server76.hosting.reg.ru", 21)
    ftp.login("u3762727", os.environ["FTP_PASSWORD"])
    ftp.prot_p()
    ftp.cwd(root)
    for path in sorted(site.rglob("*")):
        remote = path.relative_to(site).as_posix()
        if path.is_dir():
            try:
                ftp.mkd(remote)
            except error_perm:
                ftp.cwd(remote)
                ftp.cwd(root)
        else:
            with path.open("rb") as source:
                ftp.storbinary("STOR " + remote, source)
    with open("index.html", "rb") as source:
        ftp.storbinary("STOR index.html.next", source)
    ftp.rename("index.html.next", "index.html")
