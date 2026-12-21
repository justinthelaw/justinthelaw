import unittest

from check_live_resume import resume_file_id


class ResumeSmokeTest(unittest.TestCase):
    def test_accepts_matching_google_drive_preview_and_open_link(self):
        markup = """
          <a data-testid="resume-drive-link" href="https://drive.google.com/file/d/fixture-id/view?usp=sharing">Open</a>
          <iframe src="https://drive.google.com/file/d/fixture-id/preview"></iframe>
        """
        self.assertEqual(resume_file_id(markup), "fixture-id")

    def test_rejects_missing_or_different_preview(self):
        markup = '<a data-testid="resume-drive-link" href="https://drive.google.com/file/d/one/view">Open</a>'
        with self.assertRaisesRegex(ValueError, "preview"):
            resume_file_id(markup)

    def test_rejects_non_drive_links(self):
        markup = '<a data-testid="resume-drive-link" href="https://example.invalid/file/d/one/view">Open</a>'
        with self.assertRaisesRegex(ValueError, "Drive"):
            resume_file_id(markup)


if __name__ == "__main__":
    unittest.main()
