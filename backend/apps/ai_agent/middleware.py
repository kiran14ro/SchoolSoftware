import time
from django.http import JsonResponse


class AIRateLimitMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path.startswith('/api/ai/') and request.method in ('POST', 'DELETE'):
            user = getattr(request, 'user', None)
            if user and user.is_authenticated:
                try:
                    from django.core.cache import cache
                    user_id = user.id
                    minute_key = f'ai_rate:{user_id}:{int(time.time()) // 60}'
                    current = cache.get(minute_key, 0)

                    max_per_minute = 30
                    if current >= max_per_minute:
                        return JsonResponse({
                            'error': 'Rate limit exceeded. Please wait a moment.',
                            'retry_after': 60 - (int(time.time()) % 60),
                        }, status=429)

                    cache.set(minute_key, current + 1, timeout=120)

                    daily_key = f'ai_rate_daily:{user_id}:{time.strftime("%Y-%m-%d")}'
                    daily_count = cache.get(daily_key, 0)
                    max_daily = 500

                    if daily_count >= max_daily:
                        return JsonResponse({
                            'error': 'Daily AI limit reached. Please try again tomorrow.',
                        }, status=429)

                    cache.set(daily_key, daily_count + 1, timeout=86400)
                except Exception:
                    # If cache/Redis is unavailable, skip rate limiting gracefully
                    pass

        response = self.get_response(request)
        return response
