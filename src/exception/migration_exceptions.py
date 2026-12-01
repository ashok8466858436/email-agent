class MigrationError(Exception):
    """Base class for schema migration failures."""


class MigrationChecksumError(MigrationError):
    def __init__(self, revision: str, file_name: str, expected: str, actual: str) -> None:
        super().__init__(
            f"Checksum not matches for migration {revision} ({file_name}): "
            f"applied={expected}, resolved locally={actual}. "
            "Applied migrations must not be modified; create a new version instead."
        )
        self.revision = revision
        self.file_name = file_name
        self.expected = expected
        self.actual = actual


class MigrationPendingError(MigrationError):
    def __init__(self, pending: list[str]) -> None:
        super().__init__(
            f"Database schema is not up to date; pending migrations: {', '.join(pending)}. "
            "Run `python -m src.config.migration_config` before starting the app."
        )
        self.pending = pending


class MigrationFileMissingError(MigrationError):
    def __init__(self, revision: str, file_name: str) -> None:
        super().__init__(
            f"Applied migration {revision} ({file_name}) is missing locally. "
            "Applied migrations must not be deleted or renamed."
        )
        self.revision = revision
        self.file_name = file_name
