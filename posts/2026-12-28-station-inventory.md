---
title: Station inventory
date: 2026-12-28
author: root
---

## Equipment

| Item           | Units | State              |
|----------------|------:|--------------------|
| Vacuum tubes   |    48 | Good               |
| Magnetic tape  |    12 | Two reels damaged  |
| Tea            |     3 | **Critical**       |

## Procedure

1. Check the voltage before switching on.
2. Wait for the green light.
3. Load the reel:
   - side A for logs
   - side B for everything else

```
MOUNT TAPE0
READ  TAPE0 /LOGS
```

### Note

Anything marked `RESTRICTED` stays in the cabinet.

---

Request more tea.
