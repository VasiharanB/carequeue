from django.test import SimpleTestCase, TestCase

APP = "https://localhost"


class AndroidAppAccess(TestCase):
    def test_the_app_may_call_the_api_and_others_may_not(self):
        reply = self.client.get("/api/config", headers={"Origin": APP})
        self.assertEqual(reply["Access-Control-Allow-Origin"], APP)
        self.assertNotIn("Access-Control-Allow-Credentials", reply)
        for origin in ("https://evil.example", "http://localhost", "https://localhost.evil.example", "null"):
            reply = self.client.get("/api/config", headers={"Origin": origin})
            self.assertNotIn("Access-Control-Allow-Origin", reply)
            self.assertIn("Origin", reply["Vary"])

    def test_the_app_can_read_errors(self):
        reply = self.client.get("/api/me", headers={"Origin": APP, "Authorization": "Bearer old"})
        self.assertEqual(reply.status_code, 401)
        self.assertEqual(reply["Access-Control-Allow-Origin"], APP)


class AndroidAppPreflight(SimpleTestCase):
    def ask(self, path, origin):
        return self.client.options(path, headers={"Origin": origin, "Access-Control-Request-Method": "POST"})

    def test_only_the_app_gets_a_yes(self):
        reply = self.ask("/api/auth/login", APP)
        self.assertEqual(reply.status_code, 204)
        self.assertIn("Authorization", reply["Access-Control-Allow-Headers"])
        self.assertNotIn("Access-Control-Allow-Origin", self.ask("/api/auth/login", "https://evil.example"))
        self.assertNotIn("Access-Control-Allow-Origin", self.ask("/", APP))
