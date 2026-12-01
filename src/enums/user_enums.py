from enum import Enum


class UserSortField(str, Enum):
    USERNAME = "username"
    EMAIL = "email"
    IS_ACTIVE = "is_active"
    CREATED_AT = "created_at"
