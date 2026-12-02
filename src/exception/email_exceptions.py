class EmailNotFoundError(Exception):
    pass


class DuplicateThreadError(Exception):
    pass


class InvalidEmailStateError(Exception):
    pass


class EmailProcessingError(Exception):
    """The workflow failed (e.g. the LLM call errored); the received email was rolled back."""
