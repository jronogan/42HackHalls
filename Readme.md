# HackTheHalls

## Description

**Speak Human** is a Chrome extension that teaches you to speak like a normal human, not a robot.

Duolingo and other apps mostly have you rebuild set sentences from word banks and multiple choice. Speak Human puts you in an everyday situation, asks what you would say in your own words (typed or spoken), and has an AI tutor check meaning, grammar, politeness and naturalness. See the [extension](frontend/README.md) and [backend](backend/README.md) guides.

## File Structure

```
HackTheHalls/
├── backend/
│   ├── api/
│   │   ├── grade.ts
│   │   └── prompts.ts
│   ├── schemas/
│   │   └── grade.schema.ts
│   ├── services/
│   │   ├── grading.ts
│   │   └── llm.ts
│   └── utils/
│       └── package.json
└── Readme.md
```
