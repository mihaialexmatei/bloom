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
    """The model provider's content filter refused the question or its own answer."""
