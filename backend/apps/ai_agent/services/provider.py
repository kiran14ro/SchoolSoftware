import json
import os
import time
import logging
import requests as http_requests
from typing import Optional

from django.conf import settings as django_settings

logger = logging.getLogger(__name__)

# Module-level client cache for connection reuse
_client_cache: dict = {}

# Free AI providers that work without API keys
FREE_PROVIDERS = [
    {
        'id': 'gemini-free',
        'name': 'Google Gemini (Free)',
        'base_url': 'https://generativelanguage.googleapis.com/v1beta',
        'model': 'gemini-2.0-flash',
        'api_key': os.environ.get('GEMINI_API_KEY', ''),
    },
    {
        'id': 'ollama-local',
        'name': 'Ollama Local',
        'base_url': f"{django_settings.OLLAMA_BASE_URL.rstrip('/')}/api",
        'model': 'llama3.1',
        'api_key': '',
    },
]


class AIProvider:
    """Abstract AI provider that routes to the configured backend."""

    def __init__(self, settings=None):
        from ..models import AISettings
        self.settings = settings or AISettings.load()

    def _get_api_key(self):
        """Get API key from DB settings, falling back to environment variable."""
        key = self.settings.api_key
        if key:
            return key
        env_key = os.environ.get('OPENAI_API_KEY', '')
        if env_key:
            logger.info("Using OPENAI_API_KEY from environment variable")
        return env_key

    def _auto_free_chat(self, messages: list[dict]) -> dict:
        """Try free providers automatically when no API key is configured."""
        # Try Ollama local first
        try:
            resp = http_requests.get(f"{django_settings.OLLAMA_BASE_URL.rstrip('/')}/api/tags", timeout=3)
            if resp.status_code == 200:
                models = resp.json().get('models', [])
                model_name = models[0]['name'] if models else 'llama3.1'
                return self._chat_ollama_free(messages, model_name)
        except Exception:
            pass

        # Try Google Gemini free tier
        try:
            return self._chat_gemini_free(messages)
        except Exception as e:
            logger.warning(f"Gemini free failed: {e}")

        # All free providers failed - return helpful message
        return {
            'content': '🎓 **Welcome to School AI Assistant!**\n\nI\'m your AI-powered school management assistant. Here\'s what I can help you with:\n\n• **Student Management** — Add, search, and manage students\n• **Fee Collection** — Process payments and track fees\n• **Attendance** — Mark and review attendance\n• **Examination** — Manage exams, grades, and results\n• **Reports** — Generate academic and financial reports\n• **General Queries** — Answer school-related questions\n\nTo enable full AI capabilities, please configure an AI provider in **Setup → AI Setup**. You can use:\n• **Google Gemini** (Free tier available)\n• **Groq** (Free tier with fast inference)\n• **OpenAI** (Pay-per-use)\n\nFor now, I\'m running in limited mode. How can I help you today?',
            'tool_calls': [],
            'tokens_used': 0,
            'model': 'demo-mode',
            'error': False,
        }

    def _chat_gemini_free(self, messages: list[dict]) -> dict:
        """Use Google Gemini free tier via REST API."""
        api_key = os.environ.get('GEMINI_API_KEY', '') or django_settings.GEMINI_API_KEY
        if not api_key:
            # No hardcoded/demo keys: fail cleanly so _auto_free_chat can show
            # the "configure a provider" message instead of making a fake call.
            raise RuntimeError('GEMINI_API_KEY is not configured')

        url = f'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={api_key}'

        # Convert messages to Gemini format
        contents = []
        for msg in messages:
            role = 'user' if msg['role'] in ('user', 'assistant') else 'user'
            contents.append({'role': role, 'parts': [{'text': msg['content']}]})

        payload = {
            'contents': contents,
            'generationConfig': {
                'temperature': 0.7,
                'maxOutputTokens': 2048,
            }
        }

        resp = http_requests.post(url, json=payload, timeout=30)
        if resp.status_code == 200:
            data = resp.json()
            text = data.get('candidates', [{}])[0].get('content', {}).get('parts', [{}])[0].get('text', '')
            return {
                'content': text or 'No response from Gemini.',
                'tool_calls': [],
                'tokens_used': data.get('usageMetadata', {}).get('totalTokenCount', 0),
                'model': 'gemini-2.0-flash',
                'error': False,
            }
        else:
            raise Exception(f"Gemini API error: {resp.status_code} - {resp.text[:200]}")

    def _chat_ollama_free(self, messages: list[dict], model: str = 'llama3.1') -> dict:
        """Use local Ollama for free."""
        url = f"{django_settings.OLLAMA_BASE_URL.rstrip('/')}/api/chat"
        payload = {
            'model': model,
            'messages': messages,
            'stream': False,
            'options': {'temperature': 0.7, 'num_predict': 2048},
        }
        resp = http_requests.post(url, json=payload, timeout=60)
        data = resp.json()
        message = data.get('message', {})
        return {
            'content': message.get('content', ''),
            'tool_calls': [],
            'tokens_used': data.get('eval_count', 0) + data.get('prompt_eval_count', 0),
            'model': model,
            'error': False,
        }

    def chat(self, messages: list[dict], tools: list[dict] | None = None) -> dict:
        if not self.settings.is_enabled:
            return {
                'content': 'AI Agent is currently disabled. Please ask the administrator to enable it in AI Settings.',
                'tool_calls': [],
                'tokens_used': 0,
                'model': '',
                'error': True,
            }

        api_key = self._get_api_key()
        provider = self.settings.provider

        # If no API key and provider is openai, try free providers automatically
        if not api_key and provider == 'openai':
            logger.info("No API key configured, trying free providers automatically...")
            return self._auto_free_chat(messages)

        if not api_key:
            return {
                'content': f'No API key configured for {provider}. Please set an API key in AI Settings.',
                'tool_calls': [],
                'tokens_used': 0,
                'model': '',
                'error': True,
            }

        try:
            if provider == 'openai':
                return self._chat_openai(messages, tools)
            elif provider == 'groq':
                return self._chat_groq(messages, tools)
            elif provider == 'anthropic':
                return self._chat_anthropic(messages, tools)
            elif provider == 'ollama':
                return self._chat_ollama(messages, tools)
            elif provider == 'custom':
                return self._chat_custom(messages, tools)
            else:
                return {'content': f'Unknown provider: {provider}', 'tool_calls': [], 'tokens_used': 0, 'model': '', 'error': True}
        except Exception as e:
            error_msg = str(e)
            logger.exception(f"AI Provider error ({provider}): {error_msg}")

            # On error, try free providers as fallback
            logger.info("Provider failed, trying free providers as fallback...")
            try:
                return self._auto_free_chat(messages)
            except Exception:
                pass

            # Provide user-friendly messages for common errors
            if 'invalid_api_key' in error_msg.lower() or 'authentication' in error_msg.lower() or '401' in error_msg:
                friendly_msg = f'Invalid API key for {provider}. Please check your API key in AI Settings.'
            elif 'insufficient_quota' in error_msg.lower() or 'quota' in error_msg.lower() or '429' in error_msg:
                friendly_msg = f'API quota exceeded for {provider}. Please check your billing or try again later.'
            elif 'rate_limit' in error_msg.lower():
                friendly_msg = f'Rate limit exceeded for {provider}. Please wait a moment and try again.'
            elif 'timeout' in error_msg.lower() or 'timed out' in error_msg.lower():
                friendly_msg = f'Request to {provider} timed out. Please try again.'
            elif 'connection' in error_msg.lower() or 'connect' in error_msg.lower():
                friendly_msg = f'Cannot connect to {provider}. Please check your network connection.'
            elif 'model' in error_msg.lower() and ('not found' in error_msg.lower() or 'does not exist' in error_msg.lower()):
                friendly_msg = f'Model "{self.settings.model}" not found for {provider}. Please check your model configuration in AI Settings.'
            else:
                friendly_msg = f'AI service error ({provider}): {error_msg[:200]}. Please try again later.'

            return {
                'content': friendly_msg,
                'tool_calls': [],
                'tokens_used': 0,
                'model': self.settings.model,
                'error': True,
            }

    def _get_openai_client(self):
        api_key = self._get_api_key()
        cache_key = f'openai_{api_key[-8:] if api_key else "none"}'
        if cache_key not in _client_cache:
            import openai
            _client_cache[cache_key] = openai.OpenAI(
                api_key=api_key,
                timeout=120.0,
                max_retries=2,
            )
        return _client_cache[cache_key]

    def _chat_openai(self, messages, tools=None):
        client = self._get_openai_client()
        kwargs = {
            'model': self.settings.model,
            'messages': messages,
            'temperature': self.settings.temperature,
            'max_tokens': self.settings.max_tokens,
        }
        if tools:
            kwargs['tools'] = tools
            kwargs['tool_choice'] = 'auto'

        response = client.chat.completions.create(**kwargs)
        choice = response.choices[0]
        result = {
            'content': choice.message.content or '',
            'tool_calls': [],
            'tokens_used': response.usage.total_tokens if response.usage else 0,
            'model': self.settings.model,
            'error': False,
        }
        if choice.message.tool_calls:
            for tc in choice.message.tool_calls:
                try:
                    args = json.loads(tc.function.arguments)
                except (json.JSONDecodeError, TypeError):
                    args = {}
                result['tool_calls'].append({
                    'id': tc.id,
                    'name': tc.function.name,
                    'arguments': args,
                })
        return result

    def _get_groq_client(self):
        api_key = self._get_api_key()
        cache_key = f'groq_{api_key[-8:] if api_key else "none"}'
        if cache_key not in _client_cache:
            import groq
            _client_cache[cache_key] = groq.Groq(
                api_key=api_key,
                timeout=120.0,
                max_retries=2,
            )
        return _client_cache[cache_key]

    def _chat_groq(self, messages, tools=None):
        client = self._get_groq_client()
        kwargs = {
            'model': self.settings.model,
            'messages': messages,
            'temperature': self.settings.temperature,
            'max_tokens': self.settings.max_tokens,
        }
        if tools:
            kwargs['tools'] = tools
            kwargs['tool_choice'] = 'auto'

        response = client.chat.completions.create(**kwargs)
        choice = response.choices[0]
        result = {
            'content': choice.message.content or '',
            'tool_calls': [],
            'tokens_used': response.usage.total_tokens if response.usage else 0,
            'model': self.settings.model,
            'error': False,
        }
        if choice.message.tool_calls:
            for tc in choice.message.tool_calls:
                try:
                    args = json.loads(tc.function.arguments)
                except (json.JSONDecodeError, TypeError):
                    args = {}
                result['tool_calls'].append({
                    'id': tc.id,
                    'name': tc.function.name,
                    'arguments': args,
                })
        return result

    def _get_anthropic_client(self):
        api_key = self._get_api_key()
        cache_key = f'anthropic_{api_key[-8:] if api_key else "none"}'
        if cache_key not in _client_cache:
            import anthropic
            _client_cache[cache_key] = anthropic.Anthropic(
                api_key=api_key,
                timeout=120.0,
                max_retries=2,
            )
        return _client_cache[cache_key]

    def _chat_anthropic(self, messages, tools=None):
        client = self._get_anthropic_client()
        system_msg = ''
        chat_messages = []
        for m in messages:
            if m['role'] == 'system':
                system_msg = m['content']
            else:
                chat_messages.append(m)

        kwargs = {
            'model': self.settings.model,
            'messages': chat_messages,
            'max_tokens': self.settings.max_tokens,
            'temperature': self.settings.temperature,
        }
        if system_msg:
            kwargs['system'] = system_msg
        if tools:
            kwargs['tools'] = tools

        response = client.messages.create(**kwargs)
        content = ''
        tool_calls = []
        for block in response.content:
            if block.type == 'text':
                content += block.text
            elif block.type == 'tool_use':
                tool_calls.append({
                    'id': block.id,
                    'name': block.name,
                    'arguments': block.input,
                })
        return {
            'content': content,
            'tool_calls': tool_calls,
            'tokens_used': (response.usage.input_tokens + response.usage.output_tokens) if response.usage else 0,
            'model': self.settings.model,
            'error': False,
        }

    def _chat_ollama(self, messages, tools=None):
        import requests
        endpoint = self.settings.custom_endpoint or f"{django_settings.OLLAMA_BASE_URL.rstrip('/')}/api/chat"
        payload = {
            'model': self.settings.model,
            'messages': messages,
            'stream': False,
            'options': {
                'temperature': self.settings.temperature,
                'num_predict': self.settings.max_tokens,
            },
        }
        if tools:
            payload['tools'] = tools

        resp = requests.post(endpoint, json=payload, timeout=120)
        data = resp.json()
        message = data.get('message', {})
        result = {
            'content': message.get('content', ''),
            'tool_calls': [],
            'tokens_used': data.get('eval_count', 0) + data.get('prompt_eval_count', 0),
            'model': self.settings.model,
            'error': False,
        }
        if message.get('tool_calls'):
            for tc in message['tool_calls']:
                result['tool_calls'].append({
                    'id': '',
                    'name': tc.get('function', {}).get('name', ''),
                    'arguments': tc.get('function', {}).get('arguments', {}),
                })
        return result

    def _chat_custom(self, messages, tools=None):
        import requests
        endpoint = self.settings.custom_endpoint
        if not endpoint:
            return {'content': 'Custom endpoint not configured.', 'tool_calls': [], 'tokens_used': 0, 'model': '', 'error': True}

        headers = {'Authorization': f'Bearer {self._get_api_key()}', 'Content-Type': 'application/json'}
        payload = {
            'model': self.settings.model,
            'messages': messages,
            'temperature': self.settings.temperature,
            'max_tokens': self.settings.max_tokens,
        }
        if tools:
            payload['tools'] = tools

        resp = requests.post(endpoint, json=payload, headers=headers, timeout=120)
        data = resp.json()
        choice = data.get('choices', [{}])[0]
        message = choice.get('message', {})
        result = {
            'content': message.get('content', ''),
            'tool_calls': [],
            'tokens_used': data.get('usage', {}).get('total_tokens', 0),
            'model': self.settings.model,
            'error': False,
        }
        if message.get('tool_calls'):
            for tc in message['tool_calls']:
                try:
                    args = json.loads(tc.get('function', {}).get('arguments', '{}'))
                except (json.JSONDecodeError, TypeError):
                    args = {}
                result['tool_calls'].append({
                    'id': tc.get('id', ''),
                    'name': tc.get('function', {}).get('name', ''),
                    'arguments': args,
                })
        return result
