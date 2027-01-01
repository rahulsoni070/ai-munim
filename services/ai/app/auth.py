"""Only our Express API may call this service.

Express signs a small token that lives for one minute. It says which user and which shop this is.
So the shop id comes from a signed token, never from the question or from the AI.
"""
from dataclasses import dataclass

import jwt
from fastapi import Header, HTTPException

from .settings import get_settings


@dataclass(frozen=True)
class User:
    user_id: str
    shop_id: str
    role: str


def current_user(authorization: str = Header(default="")) -> User:
    try:
        payload = jwt.decode(
            authorization.removeprefix("Bearer "),
            get_settings().ai_service_secret,
            algorithms=["HS256"],
            audience="munim-ai",
            options={"require": ["exp", "aud", "sub"]},
        )
        return User(user_id=payload["sub"], shop_id=payload["shopId"], role=payload["role"])
    except (jwt.InvalidTokenError, KeyError) as error:
        raise HTTPException(401, "Only the Munim API can call this service.") from error
