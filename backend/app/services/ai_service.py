"""Optional LLM integration with a deterministic fallback response."""

import os


async def answer_question(question: str, history: list[dict]) -> str:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        return (
            "I’m in demo mode because no AI provider key is configured. "
            f"Here’s a place to start: break “{question[:120]}” into smaller ideas, "
            "look for a simple example, and ask me a more specific follow-up. "
            "Add OPENAI_API_KEY to backend/.env to enable AI-generated answers."
        )
    try:
        from openai import AsyncOpenAI

        client = AsyncOpenAI(api_key=api_key)
        messages = [
            {"role": "system", "content": "You are a friendly, patient learning assistant. Explain concepts clearly for students and use examples."}
        ]
        for item in history[-10:]:
            if item.get("role") in {"user", "assistant"} and isinstance(item.get("content"), str):
                messages.append({"role": item["role"], "content": item["content"][:2000]})
        messages.append({"role": "user", "content": question})
        response = await client.chat.completions.create(
            model=os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
            messages=messages,
            max_tokens=500,
        )
        return response.choices[0].message.content or "I could not create an answer. Please try asking another way."
    except Exception:
        return (
            "The AI service is temporarily unavailable. Please try again in a moment, "
            "or ask your instructor for help."
        )
