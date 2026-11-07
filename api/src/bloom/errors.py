class BloomError(Exception):
    pass


class MigrationError(BloomError):
    pass


class IngestError(BloomError):
    pass
