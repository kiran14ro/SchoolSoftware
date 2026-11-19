import json
from abc import ABC, abstractmethod
from typing import Any


class BaseTool(ABC):
    name: str = ''
    description: str = ''
    parameters: dict = {}
    requires_confirmation: bool = False
    required_roles: list[str] = []

    def __init__(self, user=None):
        self.user = user

    @abstractmethod
    def execute(self, **kwargs) -> dict:
        pass

    def has_permission(self) -> bool:
        if not self.required_roles:
            return True
        if not self.user:
            return False
        return self.user.role in self.required_roles

    @staticmethod
    def _make_groq_compatible(params: dict) -> dict:
        """Convert integer types to number for Groq compatibility.
        Groq strictly validates tool args but sometimes returns strings for numbers."""
        props = params.get('properties', {})
        new_props = {}
        for k, v in props.items():
            nv = dict(v)
            if nv.get('type') == 'integer':
                nv['type'] = 'number'
            new_props[k] = nv
        return {**params, 'properties': new_props}

    def to_openai_tool(self) -> dict:
        return {
            'type': 'function',
            'function': {
                'name': self.name,
                'description': self.description,
                'parameters': self.parameters,
            }
        }

    def to_groq_tool(self) -> dict:
        return {
            'type': 'function',
            'function': {
                'name': self.name,
                'description': self.description,
                'parameters': self._make_groq_compatible(self.parameters),
            }
        }

    def to_anthropic_tool(self) -> dict:
        return {
            'name': self.name,
            'description': self.description,
            'input_schema': self.parameters,
        }

    def format_result(self, data: Any, message: str = '') -> dict:
        return {
            'success': True,
            'data': data,
            'message': message or f'{self.name} executed successfully',
        }

    def format_error(self, message: str) -> dict:
        return {
            'success': False,
            'data': None,
            'message': message,
        }
