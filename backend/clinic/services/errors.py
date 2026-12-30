class RuleError(Exception):
    """A clinic rule refused the action. `code` is translated by the app."""

    def __init__(self, code, status=409):
        super().__init__(code)
        self.code = code
        self.status = status
