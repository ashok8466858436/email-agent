from functools import lru_cache

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_openai import ChatOpenAI

from src.properties.app_properties import get_config


def openai_llm_config() -> dict:
    """
    Returns the configuration for OpenAI LLM.
    """
    config = get_config()
    return {
        "model": config.OPENAI_MODEL,
        "temperature": 0.7,
        "max_tokens": 1000,
    }


@lru_cache
def get_llm() -> BaseChatModel:
    """
    Returns a shared ChatOpenAI instance configured from .env.
    """
    config = get_config()
    return ChatOpenAI(
        api_key=config.OPENAI_API_KEY,
        base_url=config.OPENAI_API_BASE,
        **openai_llm_config(),
    )


def invoke_llm(prompt: str) -> str:
    """
    Sends a prompt to the LLM and returns the response text.
    """
    return get_llm().invoke(prompt).text
