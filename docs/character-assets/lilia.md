# Lilia character asset audit

Source: [Issue #10](https://github.com/shiukun1127/aster/issues/10) (27 attached images; audited 2026-12-12).

## Asset roles

| Source order | Role | Recommended use | Integration status |
|---:|---|---|---|
| 1 | Full-body, neutral studio-like background | Reference / fallback comparison; do not use as transparent sprite | Not imported |
| 2 | Face close-up, starry background | Profile/character detail visual | Not imported |
| 3 | Wide action illustration, starry environment | Story/event scene art | Not imported |
| 4 | Seated-at-desk illustration, starry library | Study/home event scene art | Not imported |
| 5–9 | Square facial expressions | Dialogue/AI reaction expression pool | Not imported |
| 10 | Full-body transparent character cutout | Home/party/profile character sprite candidate | Not imported |
| 11 | Chibi transparent character cutout | Small companion chip / compact UI candidate | Not imported |
| 12–27 | Additional square facial expressions | Dialogue/AI reaction expression pool; retain as separate files | Not imported |

## Source attachments

1. https://github.com/user-attachments/assets/b34935f6-d7ca-4e50-afbc-c5887f4e4392
2. https://github.com/user-attachments/assets/2f681b6c-af6a-4884-b3e6-6fbdc57e5603
3. https://github.com/user-attachments/assets/9101a7eb-bf81-4c57-ab3f-0c9a1d4dd693
4. https://github.com/user-attachments/assets/8f751012-7857-486d-9ad4-efa5bfffc2a0
5. https://github.com/user-attachments/assets/56fc7823-a082-4a88-b5b0-e3c44993f436
6. https://github.com/user-attachments/assets/7a8e4e1a-b8fd-4deb-98eb-0befc8a87a68
7. https://github.com/user-attachments/assets/a1e85de3-d0af-4626-b394-2497cfb1a84f
8. https://github.com/user-attachments/assets/5de962dd-4cc1-4d83-ad01-cd1dca4dc010
9. https://github.com/user-attachments/assets/866cb04f-c9ab-4671-9c73-09933b720d45
10. https://github.com/user-attachments/assets/c7d04d1c-77c5-499d-bcc5-89dcbc135859
11. https://github.com/user-attachments/assets/a92bced6-f84c-42d4-a381-3c3151af444e
12. https://github.com/user-attachments/assets/47039df2-ce3e-4690-babc-cde0da247d36
13. https://github.com/user-attachments/assets/2884da6b-b217-4ddb-800b-8744a8547d4b
14. https://github.com/user-attachments/assets/beebc218-1811-4d44-92de-65b85abe3885
15. https://github.com/user-attachments/assets/f2c19a95-5a9d-408b-b4bf-6478d18bbd09
16. https://github.com/user-attachments/assets/0b96f005-36e4-47f6-a9b3-76eb9d9e17ce
17. https://github.com/user-attachments/assets/ebf8f32a-f671-4ee7-ba3e-c4cd90e1d921
18. https://github.com/user-attachments/assets/651baf70-2443-4fe5-ba0a-29ff07ebcd3a
19. https://github.com/user-attachments/assets/ecbc8d60-4315-4f61-a549-2c03d4a8a1da
20. https://github.com/user-attachments/assets/638fc444-c3d6-4d2c-8db8-0a5d1867f842
21. https://github.com/user-attachments/assets/625ad57e-e9a9-492d-b3d2-392a54446627
22. https://github.com/user-attachments/assets/f7ee0ccc-d433-4fed-a9f9-84047f3560d8
23. https://github.com/user-attachments/assets/214cd338-eef3-43ea-b40f-2ef3cee3c7de
24. https://github.com/user-attachments/assets/baa10e94-f1dc-430d-a0eb-e6d1749e597d
25. https://github.com/user-attachments/assets/d2fa58d0-6003-4e52-8449-c03517ffe4e3
26. https://github.com/user-attachments/assets/c816dded-85a8-47a9-bbc5-914098c6d462
27. https://github.com/user-attachments/assets/2ee16fd8-a957-43d8-998e-188e0945308e

## Implementation constraints

- Preserve the supplied art; do not redraw, recolor, or alter Lilia's face, hair, outfit, or proportions.
- Keep expression images as individual files; do not flatten them into a labeled sprite sheet.
- Use local repository assets for the app so offline/PWA use does not depend on GitHub issue attachment URLs.
- Issue #30 defines the future scene speaker/expression/background fields. Do not wire expression switching into story playback until that scene renderer is implemented.
- Issue #32 covers character encyclopedia image mapping; Issue #33 covers home placement. Keep those scopes aligned and do not reuse the party selection as a home-layout setting.
- Existing `assets/lilia.webp` is currently referenced by `characterArt()` for home, party card, and profile. This audit does not replace it until the original image and candidate crop are compared in-app.
