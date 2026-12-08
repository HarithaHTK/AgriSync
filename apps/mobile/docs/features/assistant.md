# Assistant

Roadmap tasks: B9, 2.8b.

## Who and why

Someone with a question about their work ("what should I do first?", "which stock goes off soon?") gets an answer from
their own data, without knowing which screen has it. It is the portal's assistant: same server, same read-only access.

## Flow

1. Tap **Ask** on Home.
2. Tap a suggested question, or type one.

## Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| Home | `/home` | The **Ask** button, floating at the bottom right | Ask |
| Assistant | `/assistant` | The conversation, above a text field | Send |

- The answer appears as it is written. Before the first words: "Thinking", or "Reading your data".
- The conversation isn't saved. It stays until the person clears it, signs out or closes the app.
- Under the field: "Answers can be wrong. Check important numbers."
- The button is hidden when the server has no AI set up.
- It can't change anything. It says which screen to use instead.

## API

| Action | Endpoint |
|---|---|
| Whether to show it | `GET /assistant/status` |
| Ask | `POST /assistant/chat/stream`, with `client: MOBILE` |

The phone doesn't connect to the MCP server, and no AI key is in the app. The server gives the assistant the same read-only
tools as the MCP server, for the signed-in person only.

The stream uses Server-Sent Events, which the generated client can't read. `core/api/server_events.dart` does. The server
takes at most 30 messages of 4,000 characters, so older ones are left out.

## What can go wrong

| Situation | What the user sees |
|---|---|
| No connection, or the AI fails | The question stays, with the reason and **Try again** |
| It stops part way | What was written stays, with the reason under it |

## Acceptance criteria

- [x] Given a question, when sent, then the answer appears as it is written.
- [x] Given a failure, when **Try again** is tapped, then the same question is asked once more.
- [x] Given a conversation, when the person leaves and comes back, then it is still there; after signing out it isn't.
- [x] Given no AI on the server, then there is no button.

## Not included

- Saved chats, and the greeting after sign-in. Both are on the web portal.
- Choosing which data the AI may read: on the web portal, under MCP server. The choice applies here too.
