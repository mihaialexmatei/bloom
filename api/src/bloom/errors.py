class BloomError(Exception):
    pass


class MigrationError(BloomError):
    pass


class CatalogError(BloomError):
    pass


class ParserError(BloomError):
    pass
