class BloomError(Exception):
    pass


class MigrationError(BloomError):
    pass


class CatalogError(BloomError):
    pass


class IngestError(BloomError):
    pass


class ModelError(BloomError):
    pass


class FilteredError(ModelError):
    def __init__(self, message: str, category: str | None = None) -> None:
        super().__init__(message)
        self.category = category
