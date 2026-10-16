import unittest

from app import app


class AppAssetTests(unittest.TestCase):
    def test_plotly_bundle_is_served_locally(self):
        response = app.test_client().get("/plotly.min.js")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.mimetype in {"application/javascript", "text/javascript"})
        self.assertIn(b"Plotly", response.data[:1000])


if __name__ == "__main__":
    unittest.main()
