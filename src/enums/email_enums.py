from enum import Enum


class EmailResponseEnums(Enum):
    EMAIL_SEND_SUCCESS = ("200", "Email sent successfully", "EMAIL_SEND_SUCCESS")

    def __init__(self,code:str,message:str,message_code:str):
        self.code = code
        self.message = message
        self.message_code = message_code


class EmailType(str, Enum):
    PROMOTIONAL = "PROMOTIONAL"
    COMPLAINT = "COMPLAINT"
    WISH = "WISH"
    OTHER = "OTHER"


class EmailStatus(str, Enum):
    RECEIVED = "RECEIVED"
    PENDING_APPROVAL = "PENDING_APPROVAL"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    REPLIED = "REPLIED"
    IGNORED = "IGNORED"


class ApprovalDecision(str, Enum):
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class EmailSortField(str, Enum):
    CREATED_AT = "created_at"
    UPDATED_AT = "updated_at"
    SENDER = "sender"
    SUBJECT = "subject"
    STATUS = "status"
    EMAIL_TYPE = "email_type"


class SortOrder(str, Enum):
    ASC = "asc"
    DESC = "desc"
