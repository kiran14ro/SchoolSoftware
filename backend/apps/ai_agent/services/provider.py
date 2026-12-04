import json
import os
import time
import logging
import re
import requests as http_requests

from django.conf import settings as django_settings

logger = logging.getLogger(__name__)

# Module-level client cache for connection reuse
_client_cache: dict = {}

# Providers that can work without a user-paid API key.
FREE_PROVIDER_IDS = {'auto', 'pollinations', 'ollama'}

# Pollinations text API: free, no key, supports general chat.
POLLINATIONS_URL = 'https://text.pollinations.ai/'

# Offline-first behaviour: remember a failed connectivity probe briefly so one
# AI question never spends 45s x retries discovering that the Mac is offline.
_network_offline_until = 0.0
_OFFLINE_PROBE_SECONDS = 2
_OFFLINE_CACHE_SECONDS = 60


def _network_available() -> bool:
    """Cheap connectivity probe. A response of any status means 'online'."""
    global _network_offline_until
    if os.environ.get('SCHOOLSOFTWARE_FORCE_OFFLINE') == '1':
        return False
    now = time.time()
    if now < _network_offline_until:
        return False
    try:
        http_requests.head(POLLINATIONS_URL, timeout=_OFFLINE_PROBE_SECONDS)
        return True
    except Exception:
        _network_offline_until = now + _OFFLINE_CACHE_SECONDS
        return False


def _offline_result() -> dict:
    return {
        'content': (
            'Offline mode: the external AI provider is not reachable. '
            'I will answer from local school data and built-in software guidance instead. '
            'अफलाइन मोड: बाह्य AI सेवामा पुग्न सकिएन। म स्थानीय school data र software guidance बाट उत्तर दिन्छु।'
        ),
        'tool_calls': [],
        'tokens_used': 0,
        'model': 'offline-fallback',
        'error': True,
        'offline': True,
    }


class AIProvider:
    """Routes AI chat to the configured backend, with automatic free fallback."""

    def __init__(self, settings=None):
        from ..models import AISettings
        self.settings = settings or AISettings.load()

    def _get_api_key(self):
        """Get API key from DB settings, falling back to environment variables."""
        key = (self.settings.api_key or '').strip()
        if key:
            return key
        provider = self.settings.provider
        env_map = {
            'openai': 'OPENAI_API_KEY',
            'groq': 'GROQ_API_KEY',
            'anthropic': 'ANTHROPIC_API_KEY',
            'gemini': 'GEMINI_API_KEY',
        }
        env_name = env_map.get(provider)
        if env_name:
            env_key = os.environ.get(env_name, '').strip()
            if env_key:
                logger.info("Using %s from environment", env_name)
                return env_key
        # Generic fallback for OpenAI-compatible setups.
        return os.environ.get('OPENAI_API_KEY', '').strip()

    @staticmethod
    def _normalize_messages(messages: list[dict]) -> list[dict]:
        cleaned = []
        for msg in messages or []:
            role = msg.get('role') or 'user'
            content = msg.get('content')
            if content is None:
                content = ''
            if not isinstance(content, str):
                try:
                    content = json.dumps(content, ensure_ascii=False)
                except Exception:
                    content = str(content)
            cleaned.append({'role': role, 'content': content})
        return cleaned

    def _auto_free_chat(self, messages: list[dict], reason: str = '', tools: list[dict] | None = None) -> dict:
        """Try free providers automatically. Never requires paid keys."""
        messages = self._normalize_messages(messages)
        errors = []

        # 1) Local Ollama, if installed/running.
        try:
            base = getattr(django_settings, 'OLLAMA_BASE_URL', 'http://localhost:11434').rstrip('/')
            resp = http_requests.get(f"{base}/api/tags", timeout=2)
            if resp.status_code == 200:
                models = resp.json().get('models', []) or []
                model_name = models[0].get('name') if models else (self.settings.model or 'llama3.1')
                result = self._chat_ollama_free(messages, model_name, base=base, tools=tools)
                result['fallback_reason'] = reason
                return result
        except Exception as e:
            errors.append(f"Ollama: {e}")

        # 2) No internet? Return immediately. The orchestrator answers from
        #    live DB data / built-in software guidance instead of hanging.
        if not _network_available():
            result = _offline_result()
            result['fallback_reason'] = reason or 'offline'
            return result

        # 3) Pollinations free text API - no key required.
        try:
            result = self._chat_pollinations(messages, tools=tools)
            result['fallback_reason'] = reason
            return result
        except Exception as e:
            errors.append(f"Pollinations: {e}")
            logger.warning("Pollinations free failed: %s", e)

        # 4) Gemini only if a real key is configured (not paid by app/user requirement for default path).
        gemini_key = os.environ.get('GEMINI_API_KEY', '').strip() or getattr(django_settings, 'GEMINI_API_KEY', '').strip()
        if gemini_key:
            try:
                result = self._chat_gemini_free(messages, api_key=gemini_key)
                result['fallback_reason'] = reason
                return result
            except Exception as e:
                errors.append(f"Gemini: {e}")
                logger.warning("Gemini free failed: %s", e)

        detail = '; '.join(errors[:2])
        is_rate_limit = '402' in detail or '429' in detail or 'rate limit' in detail.lower() or 'free limit reached' in detail.lower()
        if is_rate_limit:
            wait_s = self._pollinations_wait_seconds(detail, default=10)
            return {
                'content': (
                    f"Free AI provider is temporarily rate-limited (shared free limit). Please wait about {wait_s} seconds and try again.\n\n"
                    "I can still help: ask your software question again after a short wait. "
                    "For uninterrupted free AI, install Ollama locally (no payment), or optionally configure your own provider key in Setup → AI Setup."
                ),
                'tool_calls': [],
                'tokens_used': 0,
                'model': 'rate-limited',
                'error': True,
                'retry_after': wait_s,
            }

        suffix = f"\n\nTechnical detail: {detail}" if detail else ''
        return {
            'content': (
                'I could not reach a free AI provider right now. '
                'Please check your internet connection and try again. '
                'For uninterrupted free AI, install Ollama locally (no payment), or optionally set a provider key in Setup → AI Setup.'
                + suffix
            ),
            'tool_calls': [],
            'tokens_used': 0,
            'model': 'unavailable',
            'error': True,
        }

    @staticmethod
    def _pollinations_wait_seconds(text: str, default: int = 10) -> int:
        m = re.search(r'wait\s+(\d+)\s+seconds?', text or '', re.I)
        if m:
            try:
                return max(1, min(int(m.group(1)), 20))
            except Exception:
                pass
        return default

    def _chat_pollinations(self, messages: list[dict], tools: list[dict] | None = None) -> dict:
        """Free no-key chat via Pollinations. Supports general Q&A and tool calling."""
        messages = self._normalize_messages(messages)
        model = self.settings.model if self.settings.provider in ('pollinations', 'auto') and self.settings.model else 'openai-fast'
        if model == 'gpt-4o-mini':
            model = 'openai-fast'
        # Tool calling is more reliable on the 'openai' model.
        if tools and model in ('openai-fast',):
            model = 'openai'
        payload = {
            'messages': messages,
            'model': model,
        }
        if tools:
            payload['tools'] = tools
            payload['tool_choice'] = 'auto'


        last_err = None
        for attempt in range(2):
            try:
                resp = http_requests.post(POLLINATIONS_URL, json=payload, timeout=45)
            except Exception as e:
                last_err = e
                if attempt == 0:
                    time.sleep(1)
                    continue
                raise

            if resp.status_code in (402, 429):
                body = resp.text[:300]
                last_err = RuntimeError(f"Pollinations API error: {resp.status_code} - {body}")
                if attempt == 0:
                    wait_s = self._pollinations_wait_seconds(body, default=10)
                    logger.warning("Pollinations rate limited, waiting %ss before retry", wait_s)
                    time.sleep(wait_s)
                    continue
                raise last_err

            if resp.status_code >= 400:
                # Try a simple GET fallback on some failures.
                body = resp.text[:300]
                last_err = RuntimeError(f"Pollinations API error: {resp.status_code} - {body}")
                break

            content_type = resp.headers.get('content-type', '')
            data = None
            text_content = ''
            tool_calls = []
            if 'application/json' in content_type:
                try:
                    data = resp.json()
                except Exception:
                    data = None
            if isinstance(data, dict):
                # OpenAI-like shape
                choices = data.get('choices') or []
                if choices:
                    msg = choices[0].get('message', {}) or {}
                    text_content = msg.get('content') or choices[0].get('text') or ''
                    raw_tool_calls = msg.get('tool_calls') or []
                    for i, tc in enumerate(raw_tool_calls):
                        fn = tc.get('function', {}) or {}
                        args = fn.get('arguments', {})
                        if isinstance(args, str):
                            try:
                                args = json.loads(args)
                            except Exception:
                                args = {}
                        tool_calls.append({
                            'id': tc.get('id') or f'poll_tc_{i}',
                            'name': fn.get('name', ''),
                            'arguments': args or {},
                        })
                if not text_content:
                    text_content = data.get('content') or data.get('text') or data.get('response') or ''
                if not tool_calls and isinstance(data.get('tool_calls'), list):
                    for i, tc in enumerate(data.get('tool_calls') or []):
                        fn = tc.get('function', {}) or {}
                        args = fn.get('arguments', {})
                        if isinstance(args, str):
                            try: args = json.loads(args)
                            except Exception: args = {}
                        tool_calls.append({'id': tc.get('id') or f'poll_tc_{i}', 'name': fn.get('name', ''), 'arguments': args or {}})
            elif isinstance(data, str):
                text_content = data
            elif data is not None:
                text_content = json.dumps(data, ensure_ascii=False)
            else:
                text_content = resp.text

            text_content = (text_content or '').strip()
            if text_content or tool_calls:
                return {
                    'content': text_content,
                    'tool_calls': tool_calls,
                    'tokens_used': 0,
                    'model': model + ' (pollinations-free)',
                    'error': False,
                }
            last_err = RuntimeError('Pollinations returned an empty response')
            break

        # GET fallback for last user prompt - useful when POST is rate-limited/blocked.
        # Skip GET fallback when tools are present, because GET can't carry tool schemas.
        last_user = next((m.get('content', '') for m in reversed(messages) if m.get('role') == 'user'), '')
        if last_user and not tools:
            try:
                prompt = last_user.strip()[:1500]
                url = POLLINATIONS_URL + http_requests.utils.quote(prompt, safe='')
                resp = http_requests.get(url, params={'model': model}, timeout=45)
                if resp.status_code == 200:
                    text = (resp.text or '').strip()
                    if text and not text.lower().startswith('free limit reached'):
                        return {
                            'content': text,
                            'tool_calls': [],
                            'tokens_used': 0,
                            'model': model + ' (pollinations-free-get)',
                            'error': False,
                        }
                if resp.status_code in (402, 429):
                    raise RuntimeError(f"Pollinations API error: {resp.status_code} - {resp.text[:200]}")
            except Exception as e:
                last_err = e

        if last_err:
            raise last_err
        raise RuntimeError('Pollinations failed')

    def _chat_gemini_free(self, messages: list[dict], api_key: str = None) -> dict:
        """Use Google Gemini via REST API. Requires GEMINI_API_KEY env/config."""
        api_key = (api_key or os.environ.get('GEMINI_API_KEY', '') or getattr(django_settings, 'GEMINI_API_KEY', '')).strip()
        if not api_key:
            raise RuntimeError('GEMINI_API_KEY is not configured')

        model = self.settings.model if self.settings.provider == 'gemini' and self.settings.model else 'gemini-2.0-flash'
        url = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}'

        contents = []
        system_parts = []
        for msg in self._normalize_messages(messages):
            role = msg['role']
            if role == 'system':
                system_parts.append(msg['content'])
                continue
            gemini_role = 'model' if role == 'assistant' else 'user'
            contents.append({'role': gemini_role, 'parts': [{'text': msg['content']}]})
        if not contents:
            contents = [{'role': 'user', 'parts': [{'text': 'Hello'}]}]

        payload = {
            'contents': contents,
            'generationConfig': {
                'temperature': float(self.settings.temperature or 0.7),
                'maxOutputTokens': int(self.settings.max_tokens or 2048),
            },
        }
        if system_parts:
            payload['systemInstruction'] = {'parts': [{'text': '\n\n'.join(system_parts)}]}

        resp = http_requests.post(url, json=payload, timeout=45)
        if resp.status_code >= 400:
            raise RuntimeError(f"Gemini API error: {resp.status_code} - {resp.text[:200]}")
        data = resp.json()
        candidates = data.get('candidates', []) or []
        parts = candidates[0].get('content', {}).get('parts', []) if candidates else []
        text = ''.join(p.get('text', '') for p in parts if isinstance(p, dict)).strip()
        return {
            'content': text or 'No response from Gemini.',
            'tool_calls': [],
            'tokens_used': data.get('usageMetadata', {}).get('totalTokenCount', 0),
            'model': model,
            'error': False,
        }

    def _chat_ollama_free(self, messages: list[dict], model: str = 'llama3.1', base: str = None, tools: list[dict] | None = None) -> dict:
        """Use local Ollama for free."""
        base = (base or getattr(django_settings, 'OLLAMA_BASE_URL', 'http://localhost:11434')).rstrip('/')
        url = f"{base}/api/chat"
        payload = {
            'model': model,
            'messages': self._normalize_messages(messages),
            'stream': False,
            'options': {
                'temperature': float(self.settings.temperature or 0.7),
                'num_predict': int(self.settings.max_tokens or 2048),
            },
        }
        if tools:
            payload['tools'] = tools
        resp = http_requests.post(url, json=payload, timeout=90)
        if resp.status_code >= 400:
            raise RuntimeError(f"Ollama API error: {resp.status_code} - {resp.text[:200]}")
        data = resp.json()
        message = data.get('message', {}) or {}
        tool_calls = []
        for i, tc in enumerate(message.get('tool_calls') or []):
            fn = tc.get('function', {}) or {}
            args = fn.get('arguments', {})
            if isinstance(args, str):
                try:
                    args = json.loads(args)
                except Exception:
                    args = {}
            tool_calls.append({'id': tc.get('id') or f'ollama_tc_{i}', 'name': fn.get('name', ''), 'arguments': args or {}})
        return {
            'content': (message.get('content') or '').strip(),
            'tool_calls': tool_calls,
            'tokens_used': data.get('eval_count', 0) + data.get('prompt_eval_count', 0),
            'model': model,
            'error': False,
        }

    def chat(self, messages: list[dict], tools: list[dict] | None = None) -> dict:
        if not self.settings.is_enabled:
            return {
                'content': 'AI Assistant is currently disabled. Please enable it in Setup → AI Setup.',
                'tool_calls': [],
                'tokens_used': 0,
                'model': '',
                'error': True,
            }

        messages = self._normalize_messages(messages)
        provider = (self.settings.provider or 'auto').strip().lower()
        api_key = self._get_api_key()

        # Auto mode always uses free providers and should work with no setup.
        if provider == 'auto':
            return self._auto_free_chat(messages, tools=tools)

        # Pollinations is explicit free provider.
        if provider == 'pollinations':
            try:
                return self._chat_pollinations(messages, tools=tools)
            except Exception as e:
                logger.warning("Pollinations provider failed: %s", e)
                return self._auto_free_chat(messages, reason=str(e), tools=tools)

        # OpenAI selected but no key: keep old behavior of free fallback.
        if provider == 'openai' and not api_key:
            logger.info("No API key configured for OpenAI, using automatic free provider")
            return self._auto_free_chat(messages, reason='OpenAI key not configured', tools=tools)

        # Ollama can run without key.
        if provider == 'ollama':
            try:
                return self._chat_ollama(messages, tools)
            except Exception as e:
                logger.warning("Ollama provider failed: %s", e)
                return self._auto_free_chat(messages, reason=str(e), tools=tools)

        # Other providers require keys.
        if provider in ('groq', 'anthropic', 'custom', 'gemini') and not api_key:
            return self._auto_free_chat(messages, reason=f'{provider} key not configured', tools=tools)

        try:
            if provider == 'openai':
                return self._chat_openai(messages, tools)
            if provider == 'groq':
                return self._chat_groq(messages, tools)
            if provider == 'anthropic':
                return self._chat_anthropic(messages, tools)
            if provider == 'gemini':
                return self._chat_gemini_free(messages, api_key=api_key)
            if provider == 'custom':
                return self._chat_custom(messages, tools)
            return self._auto_free_chat(messages, reason=f'Unknown provider: {provider}')
        except Exception as e:
            error_msg = str(e)
            logger.exception("AI Provider error (%s): %s", provider, error_msg)
            # Fallback to free provider for continuity, except when user explicitly chose a paid provider and it failed auth/quota?
            # User asked for automatic free AI; fallback keeps assistant answering.
            try:
                result = self._auto_free_chat(messages, reason=error_msg, tools=tools)
                if not result.get('error'):
                    return result
            except Exception:
                pass

            if 'invalid_api_key' in error_msg.lower() or 'authentication' in error_msg.lower() or '401' in error_msg:
                friendly_msg = f'Invalid API key for {provider}. Please check your API key in AI Settings.'
            elif 'insufficient_quota' in error_msg.lower() or 'quota' in error_msg.lower() or '429' in error_msg:
                friendly_msg = f'API quota/rate limit reached for {provider}. Please try again later or use Auto (Free).'
            elif 'rate_limit' in error_msg.lower():
                friendly_msg = f'Rate limit exceeded for {provider}. Please wait a moment and try again.'
            elif 'timeout' in error_msg.lower() or 'timed out' in error_msg.lower():
                friendly_msg = f'Request to {provider} timed out. Please try again.'
            elif 'connection' in error_msg.lower() or 'connect' in error_msg.lower():
                friendly_msg = f'Cannot connect to {provider}. Please check your network/internet connection.'
            elif 'model' in error_msg.lower() and ('not found' in error_msg.lower() or 'does not exist' in error_msg.lower()):
                friendly_msg = f'Model "{self.settings.model}" not found for {provider}. Please check model configuration in AI Settings.'
            else:
                friendly_msg = f'AI service error ({provider}): {error_msg[:200]}'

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
        base = getattr(django_settings, 'OLLAMA_BASE_URL', 'http://localhost:11434').rstrip('/')
        endpoint = self.settings.custom_endpoint or f"{base}/api/chat"
        payload = {
            'model': self.settings.model or 'llama3.1',
            'messages': self._normalize_messages(messages),
            'stream': False,
            'options': {
                'temperature': float(self.settings.temperature or 0.7),
                'num_predict': int(self.settings.max_tokens or 2048),
            },
        }
        if tools:
            payload['tools'] = tools

        resp = http_requests.post(endpoint, json=payload, timeout=120)
        if resp.status_code >= 400:
            raise RuntimeError(f"Ollama API error: {resp.status_code} - {resp.text[:200]}")
        data = resp.json()
        message = data.get('message', {}) or {}
        result = {
            'content': (message.get('content') or '').strip(),
            'tool_calls': [],
            'tokens_used': data.get('eval_count', 0) + data.get('prompt_eval_count', 0),
            'model': payload['model'],
            'error': False,
        }
        if message.get('tool_calls'):
            for i, tc in enumerate(message['tool_calls']):
                fn = tc.get('function', {}) or {}
                args = fn.get('arguments', {})
                if isinstance(args, str):
                    try:
                        args = json.loads(args)
                    except Exception:
                        args = {}
                result['tool_calls'].append({
                    'id': f'ollama_tc_{i}',
                    'name': fn.get('name', ''),
                    'arguments': args or {},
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
