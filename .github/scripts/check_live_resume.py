"""Opt-in signed-out probe for the deployed résumé configuration and PDF endpoint."""

import re
from html.parser import HTMLParser
from urllib.parse import urlencode
from urllib.request import urlopen


PORTFOLIO = "https://justinthelaw.github.io/justinthelaw/"
DRIVE_FILE = r"https://drive\.google\.com/file/d/([\w-]+)"


class ResumeMarkup(HTMLParser):
    def __init__(self):
        super().__init__()
        self.open_link = ""
        self.previews = set()

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "a" and values.get("data-testid") == "resume-drive-link":
            self.open_link = values.get("href") or ""
        if tag == "iframe":
            self.previews.add(values.get("src"))


def resume_file_id(markup):
    parser = ResumeMarkup()
    parser.feed(markup)
    linked = re.fullmatch(DRIVE_FILE + r"/view(?:\?[^#]*)?", parser.open_link)
    if not linked:
        raise ValueError("Portfolio does not expose the expected Google Drive link.")
    file_id = linked[1]
    if f"https://drive.google.com/file/d/{file_id}/preview" not in parser.previews:
        raise ValueError("The configured embed does not match the linked Drive file preview.")
    return file_id


def main():
    # urllib does not retain cookies by default. Read only the PDF signature.
    with urlopen(PORTFOLIO, timeout=20) as response:
        file_id = resume_file_id(response.read().decode("utf-8"))
    print("Pages points to the same Drive file for the embed and open link.")
    query = urlencode({"id": file_id, "export": "download"})
    with urlopen(f"https://drive.usercontent.google.com/download?{query}", timeout=20) as response:
        if response.read(5) != b"%PDF-":
            raise ValueError("Signed-out Drive download did not return a PDF.")
    print("Signed-out download returned PDF bytes; browser embed rendering was not checked.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        raise SystemExit(f"Résumé smoke failed: {error}") from error
